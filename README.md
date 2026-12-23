> **Note:** This fork is no longer actively maintained. The code and releases stay available.

# Push

[![Test](https://github.com/z00mggwp/push.js/actions/workflows/test.yml/badge.svg)](https://github.com/z00mggwp/push.js/actions/workflows/test.yml)

Notifications for websites, with one API for desktop and Android browsers. A maintained fork of [push.js](https://github.com/Nickersoft/push.js) by Tyler Nickerson, which is archived. It is an independent continuation and is not run by the original author.

```js
button.onclick = () =>
    Push.create('Your order is ready', {
        body: 'Pick it up at the counter.',
        icon: '/icon.png',
        link: '/orders/42',
        onClick: () => console.log('clicked')
    });
```

It asks for permission when needed. On Android, where websites cannot show notifications directly, it uses a service worker.

## Install

Not on npm yet, so install it from GitHub under the name your code already uses:

```sh
npm install push.js@github:z00mggwp/push.js
```

Or copy [`bin/push.min.js`](bin/push.min.js) and use `<script src="push.min.js"></script>`.

For Android, also copy [`bin/serviceWorker.min.js`](bin/serviceWorker.min.js) to the root of your website. If you already have a service worker, add `importScripts('/serviceWorker.min.js')` to it and set `Push.config({ serviceWorker: '/your-worker.js' })`.

Your site must use https (`localhost` works too).

## Use

- `Push.create(title, options)` returns a promise with `{ get(), close() }`
- Options: `body`, `icon`, `image`, `badge`, `link`, `timeout` (ms), `tag`, `silent`, `requireInteraction`, `vibrate`, `data`, `lang`, `dir`, `renotify`, `timestamp`, and the functions `onShow`, `onClick`, `onClose`, `onError`
- `Push.close(tag)`, `Push.clear()`, `Push.count()`, `Push.supported()`
- `Push.Permission.request()`, `.has()`, `.get()`
- `Push.config({ serviceWorker, fallback })`: `fallback(options)` is called in browsers without notifications

## Good to know

- Browsers only ask for permission after a click. Call `create()` or `request()` in a click handler.
- Notifications are shown while your page is open. To reach people when it is closed you need a server and the [Push API](https://developer.mozilla.org/docs/Web/API/Push_API); this library does not do that.
- On an iPhone, notifications only work when the website was added to the home screen.
- When a page on Android was closed and someone clicks its notification, `link` still opens but `onClick` cannot run.

Coming from version 1? See the [changelog](CHANGELOG.md): update `serviceWorker.min.js` too.

## Develop

`npm install`, then `npm test`. It runs the original tests in Chrome or Edge, and tests for Android with stand-ins.

## Credits
Push is based off the following work:

1. [HTML5-Desktop-Notifications](https://github.com/ttsvetko/HTML5-Desktop-Notifications) by [Tsvetan Tsvetkov](https://github.com/ttsvetko)
2. [notify.js](https://github.com/alexgibson/notify.js) by [Alex Gibson](https://github.com/alexgibson)
