// The parts that need Android or a service worker, with stand-ins for the browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { Push, safeLink } from '../src/push.js';

const tick = () => new Promise(r => setTimeout(r, 5));

/** A window like Chrome on Android, connected to the real service worker file. */
function android({ permission = 'granted', failShow, failRegister, active = true } = {}) {
    const shown = [];
    const handlers = {};
    const opened = [];
    const focused = [];
    const messages = new EventTarget();
    const page = { url: 'https://site.test/start', postMessage: data => messages.dispatchEvent(Object.assign(new Event('message'), { data: structuredClone(data) })), focus: () => focused.push(page.url) };
    const worker = { clients: { matchAll: async () => [page], openWindow: async url => opened.push(url) }, addEventListener: (n, f) => (handlers[n] = f) };
    vm.runInNewContext(readFileSync(new URL('../bin/serviceWorker.min.js', import.meta.url), 'utf8'), { self: worker, Function: () => assert.fail('text was run as code') });
    const registration = {
        active: active ? {} : null,
        async showNotification(title, options) {
            if (failShow) throw new Error('no space');
            const n = { title, ...options, data: structuredClone(options.data), close: () => shown.splice(shown.indexOf(n), 1) };
            shown.push(n);
        },
        getNotifications: async () => [...shown]
    };
    messages.register = async path => {
        messages.path = path;
        if (failRegister) throw new Error('404');
        return registration;
    };
    messages.ready = Promise.resolve({ ...registration, active: {} });
    messages.startMessages = () => {};
    const win = {
        location: { href: 'https://site.test/start' },
        navigator: { serviceWorker: messages },
        Notification: Object.assign(function () { throw new TypeError('Illegal constructor'); }, { permission })
    };
    const fire = async (name, notification) => {
        const waits = [];
        handlers[name]({ notification, waitUntil: p => waits.push(p) });
        await Promise.all(waits);
        await tick();
    };
    return { push: new Push(win), win, shown, opened, focused, fire, messages };
}

test('Android: click and close reach the page, also with arrow functions', async () => {
    const a = android();
    const seen = [];
    const wrapper = await a.push.create('Hi', { body: 'b', image: 'i.png', onShow: () => seen.push('show'), onClick: () => seen.push('click'), onClose: () => seen.push('close') });
    assert.equal(a.messages.path, '/serviceWorker.min.js');
    assert.deepEqual([a.shown[0].title, a.shown[0].body, a.shown[0].image, a.push.count()], ['Hi', 'b', 'i.png', 1]);
    assert.equal(wrapper.get().title, 'Hi');
    await a.fire('notificationclick', a.shown[0]);
    assert.deepEqual(seen, ['show', 'click', 'close']);
    assert.deepEqual([a.push.count(), a.focused.length], [0, 1]);
});

test('Android: links open once, focus an open page, and are never code', async () => {
    const a = android();
    await a.push.create('x', { link: '/news?a=1#top' });
    await a.fire('notificationclick', a.shown[0]);
    assert.deepEqual(a.opened, ['https://site.test/news?a=1#top']);
    await a.push.create('y', { link: '/start/' });
    await a.fire('notificationclick', a.shown[0]);
    assert.deepEqual([a.opened.length, a.focused.length], [1, 1]);
    await a.push.create('z', { link: 'javascript:alert(1)' });
    assert.equal(a.shown[0].data.link, null);
});

test('data from strangers is never run', async () => {
    const a = android();
    let clicks = 0;
    await a.push.create('x', { data: { onClick: 'steal()', key: 'other', from: 'me' }, onClick: () => clicks++ });
    assert.equal(a.shown[0].data.user.onClick, 'steal()');
    await a.fire('notificationclick', a.shown[0]);
    assert.equal(clicks, 1);
});

test('two notifications do not mix, and messages of the website are ignored', async () => {
    const a = android();
    const seen = [];
    await Promise.all(['one', 'two'].map(n => a.push.create(n, { onClick: () => seen.push(n) })));
    a.messages.dispatchEvent(Object.assign(new Event('message'), { data: 'not JSON {' }));
    a.messages.dispatchEvent(Object.assign(new Event('message'), { data: null }));
    await a.fire('notificationclick', a.shown.find(n => n.title === 'two'));
    assert.deepEqual([seen, a.push.count()], [['two'], 1]);
});

test('Android: problems reject the promise', async () => {
    await assert.rejects(android({ failShow: true }).push.create('x'), /could not show.*no space/);
    await assert.rejects(android({ failRegister: true }).push.create('x'), /could not register.*404/);
    await assert.rejects(android({ permission: 'denied' }).push.create('x'), /permission request declined/);
    assert.ok(await android({ active: false }).push.create('x'));
});

test('Android: closing from the page calls onClose once', async () => {
    const a = android();
    let closed = 0;
    const wrapper = await a.push.create('x', { tag: 't', onClose: () => closed++ });
    assert.equal(a.push.close('t'), true);
    wrapper.close();
    assert.deepEqual([closed, a.shown.length, a.push.count()], [1, 0, 0]);
});

function desktop(permission = 'granted') {
    const made = [];
    class Notification extends EventTarget {
        static permission = permission;
        constructor(title, options) {
            super();
            Object.assign(this, options, { title });
            made.push(this);
        }
        close() { this.dispatchEvent(new Event('close')); }
    }
    const opened = [];
    return { push: new Push({ Notification, location: { href: 'https://site.test/' }, open: u => opened.push(u) }), made, opened, Notification };
}

test('desktop: all options arrive, icon with sizes works', async () => {
    const d = desktop();
    const options = { body: 'b', silent: true, image: 'i', badge: 'g', data: 7, icon: { x16: '16.png', x32: '32.png' }, timeout: 0 };
    await d.push.create('t', options);
    const n = d.made[0];
    assert.deepEqual([n.silent, n.image, n.badge, n.data, n.icon, n.timeout], [true, 'i', 'g', 7, '32.png', undefined]);
    await d.push.create('t', { icon: null });
    assert.equal('icon' in d.made[1], false);
});

test('desktop: link and async onClick', async () => {
    const d = desktop();
    let clicks = 0;
    let closed = 0;
    await d.push.create('t', { link: '/a', onClick: async () => clicks++, onClose: () => closed++ });
    d.made[0].dispatchEvent(new Event('click'));
    assert.deepEqual([d.opened, clicks, closed, d.push.count()], [['https://site.test/a'], 1, 1, 0]);
});

test('permission: promise, functions, old Safari, and other errors are not called "declined"', async () => {
    const d = desktop('default');
    d.Notification.requestPermission = done => void setTimeout(() => done('granted'), 1);
    await d.push.create('t');
    d.Notification.requestPermission = async () => 'denied';
    await assert.rejects(d.push.create('t'), /declined/);
    const seen = [];
    d.push.Permission.request(() => seen.push('yes'), () => seen.push('no'));
    await tick();
    assert.deepEqual(seen, ['no']);
    d.Notification.requestPermission = async () => 'granted';
    d.push.config({ fallback() {} });
    const broken = new Push({ Notification: Object.assign(function () { throw new Error('real reason'); }, { permission: 'default', requestPermission: async () => 'granted' }) });
    await assert.rejects(broken.create('t'), /real reason/);
});

test('fallback, settings and links', async () => {
    const p = new Push({});
    let got;
    p.config({ fallback: o => (got = o) });
    const options = { body: 'b' };
    assert.equal(await p.create('t', options), null);
    assert.deepEqual([got, options, p.supported()], [{ body: 'b', title: 't' }, { body: 'b' }, false]);
    p.config(JSON.parse('{"__proto__": {"polluted": 1}}'));
    assert.equal({}.polluted, undefined);
    assert.deepEqual([safeLink('data:text/html,x', 'https://a.b'), safeLink('//c.d/e', 'https://a.b'), safeLink('http://[', 'https://a.b')], [null, 'https://c.d/e', null]);
});

test('works with require() and import', async () => {
    const required = createRequire(import.meta.url)('../bin/push.min.js');
    assert.equal(typeof required.create, 'function');
    assert.equal(typeof (await import('../bin/push.mjs')).default.create, 'function');
});
