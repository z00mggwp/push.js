// Push: notifications for websites, with one API for desktop and Android browsers.
//
// Desktop browsers create notifications with `new Notification()`. Chrome and other browsers on Android do not allow
// that; there a service worker has to show them, and tells this page about clicks and closing (see serviceWorker.js).

const PREFIX = 'PushError:';
const MARK = 'push.js';

export const errors = {
    incompatible: `${PREFIX} Push.js is incompatible with browser.`,
    invalid_plugin: `${PREFIX} plugin class missing from plugin manifest (invalid plugin). Please check the documentation.`,
    invalid_title: `${PREFIX} title of notification must be a string`,
    permission_denied: `${PREFIX} permission request declined`,
    sw_notification_error: `${PREFIX} could not show a ServiceWorker notification due to the following reason: `,
    sw_registration_error: `${PREFIX} could not register the ServiceWorker due to the following reason: `
};

const isFunction = value => typeof value === 'function';
const isObject = value => typeof value === 'object' && value !== null;

function merge(target, source) {
    for (const key of Object.keys(source)) {
        if (key === '__proto__') continue;
        if (Object.prototype.hasOwnProperty.call(target, key) && isObject(target[key]) && isObject(source[key])) merge(target[key], source[key]);
        else target[key] = source[key];
    }
}

/** Options that browsers understand themselves. */
const NATIVE = ['body', 'tag', 'lang', 'dir', 'image', 'badge', 'renotify', 'requireInteraction', 'silent', 'timestamp', 'vibrate'];

function nativeOptions(options) {
    const out = {};
    for (const name of NATIVE) if (options[name] !== undefined) out[name] = options[name];
    const icon = isObject(options.icon) ? options.icon.x32 || options.icon.x16 : options.icon;
    if (icon !== undefined && icon !== null) out.icon = icon;
    return out;
}

/** The address to open on click, or null. Only web addresses: "javascript:" would run code. */
export function safeLink(link, base) {
    if (typeof link !== 'string' || !link) return null;
    try {
        const url = new URL(link, base);
        return /^https?:$/.test(url.protocol) ? url.href : null;
    } catch (e) {
        return null;
    }
}

export class Permission {
    constructor(win) {
        this._win = win;
        this.GRANTED = 'granted';
        this.DEFAULT = 'default';
        this.DENIED = 'denied';
    }

    /**
     * Asks the user for permission. Browsers only show the question after a click or key press.
     * @param {Function} [onGranted] @deprecated use the promise
     * @param {Function} [onDenied] @deprecated use the promise
     * @returns {Promise<void> | undefined} rejects when permission is denied
     */
    request(onGranted, onDenied) {
        const yes = () => isFunction(onGranted) && onGranted();
        const no = () => isFunction(onDenied) && onDenied();
        if (arguments.length && this.get() !== this.DEFAULT) {
            if (this.has()) yes();
            else no();
            return undefined;
        }
        const asked = this._ask().then(result => {
            if (result !== this.GRANTED) throw new Error(errors.permission_denied);
        });
        if (!arguments.length) return asked;
        asked.then(yes, no);
        return undefined;
    }

    _ask() {
        const existing = this.get();
        const api = this._win.Notification;
        if (existing !== this.DEFAULT || !api || !isFunction(api.requestPermission)) return Promise.resolve(existing);
        return new Promise((resolve, reject) => {
            // Safari before version 15 calls the function and returns nothing
            const answer = api.requestPermission(resolve);
            if (answer && isFunction(answer.then)) answer.then(resolve, reject);
        });
    }

    has() {
        return this.get() === this.GRANTED;
    }

    get() {
        const api = this._win.Notification;
        return api ? api.permission : this.GRANTED; // without support, create() uses the fallback
    }
}

export class Push {
    constructor(win) {
        this._win = win;
        this._nextId = 0;
        this._open = new Map(); // id -> { notification, options, wrapper }
        this._configuration = { serviceWorker: '/serviceWorker.min.js', fallback() {} };
        this.Permission = new Permission(win);
    }

    /**
     * Shows a notification, after asking for permission if needed.
     * @param {string} title
     * @param {object} [options]
     * @returns {Promise<{ get: Function, close: Function } | null>} null when the fallback was used
     */
    create(title, options) {
        if (typeof title !== 'string') throw new Error(errors.invalid_title);
        options = Object.assign({}, options);
        const ready = this.Permission.has() ? Promise.resolve() : this.Permission.request();
        return ready.then(() => this._show(title, options));
    }

    _show(title, options) {
        const win = this._win;
        if (!win.Notification) {
            this._configuration.fallback(Object.assign({}, options, { title }));
            return null;
        }
        let notification;
        try {
            notification = new win.Notification(title, Object.assign(nativeOptions(options), options.data !== undefined && { data: options.data }));
        } catch (e) {
            // Browsers on Android have the constructor, but it always throws
            if (win.navigator && win.navigator.serviceWorker) return this._showInWorker(title, options);
            throw e;
        }

        const entry = this._add(notification, options);
        const listen = (name, handler) => notification.addEventListener(name, handler);
        if (isFunction(options.onShow)) listen('show', options.onShow);
        if (isFunction(options.onError)) listen('error', options.onError);
        listen('click', event => {
            const link = safeLink(options.link, win.location && win.location.href);
            if (link) {
                win.open(link);
                entry.wrapper.close();
            }
            if (isFunction(options.onClick)) options.onClick.call(notification, event);
        });
        listen('close', entry.closed);
        return entry.wrapper;
    }

    _showInWorker(title, options) {
        const container = this._win.navigator.serviceWorker;
        // Notifications outlive the page, so a number could belong to an older one
        const key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
        const data = { from: MARK, key, link: safeLink(options.link, this._win.location.href), user: options.data };
        this._listen(container);

        return container
            .register(this._configuration.serviceWorker)
            .then(registration => (registration.active ? registration : container.ready))
            .catch(error => {
                throw new Error(errors.sw_registration_error + error.message);
            })
            .then(registration =>
                registration
                    .showNotification(title, Object.assign(nativeOptions(options), { data }))
                    .then(() => registration.getNotifications())
                    .catch(error => {
                        throw new Error(errors.sw_notification_error + error.message);
                    })
            )
            .then(list => {
                const notification = list.find(n => n.data && n.data.key === key);
                const entry = this._add(notification || { tag: options.tag, close() {} }, options, key);
                if (isFunction(options.onShow)) options.onShow.call(notification);
                return entry.wrapper;
            });
    }

    /** Hears from the service worker when the user clicks or closes a notification. */
    _listen(container) {
        if (this._listening) return;
        this._listening = true;
        container.addEventListener('message', event => {
            const message = event.data;
            if (!isObject(message) || message.from !== MARK) return; // other messages of the website
            for (const entry of this._open.values()) {
                if (entry.key !== message.key) continue;
                if (message.action === 'click' && isFunction(entry.options.onClick)) entry.options.onClick.call(entry.notification, event);
                if (message.action === 'close') entry.closed();
            }
        });
        if (isFunction(container.startMessages)) container.startMessages();
    }

    _add(notification, options, key) {
        const id = this._nextId++;
        let told = false;
        const entry = {
            notification,
            options,
            key,
            /** The notification is gone: forget it, and tell the website once. */
            closed: () => {
                this._open.delete(id);
                if (!told && isFunction(options.onClose)) options.onClose.call(this, notification);
                told = true;
            },
            wrapper: {
                get: () => (this._open.has(id) ? notification : undefined),
                close: () => {
                    this._close(id);
                }
            }
        };
        this._open.set(id, entry);
        if (options.timeout) setTimeout(entry.wrapper.close, options.timeout);
        return entry;
    }

    _close(id) {
        const entry = this._open.get(id);
        if (!entry) return false;
        this._open.delete(id);
        entry.notification.close(); // desktop browsers send a "close" event now, service workers do not
        if (entry.key) entry.closed();
        return true;
    }

    /** Number of open notifications made by this page. */
    count() {
        return this._open.size;
    }

    /** Closes the notification with this tag. */
    close(tag) {
        for (const [id, { notification }] of this._open) if (notification.tag === tag) return this._close(id);
        return false;
    }

    /** Closes all notifications. */
    clear() {
        return [...this._open.keys()].every(id => this._close(id));
    }

    supported() {
        return this._win.Notification !== undefined;
    }

    /** Changes settings, and returns all of them. */
    config(settings) {
        if (isObject(settings)) merge(this._configuration, settings);
        return this._configuration;
    }

    /** Adds the functions of a plugin to this object. */
    extend(manifest) {
        if (!Object.prototype.hasOwnProperty.call(manifest, 'plugin')) throw new Error(errors.invalid_plugin);
        if (isObject(manifest.config)) this.config(manifest.config);
        const plugin = new manifest.plugin(this.config());
        for (const name of Object.keys(plugin)) if (isFunction(plugin[name])) this[name] = plugin[name];
    }
}
