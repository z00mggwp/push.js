# Changelog

## 2.0.0

First release of the maintained fork.

**Security**

- Functions are no longer turned into text and run with `new Function` in the service worker. Text in `options.data.onClick` could be run as code. Functions now run in your page, with access to its variables.
- `link` only opens http and https addresses.

**Fixed**

- `onClick` and `onClose` work on Android with arrow, async and method functions (#269, #118, #68).
- `create()` rejects when a notification cannot be shown on Android. Before, the promise never ended.
- The real error is given instead of "permission request declined" when something else went wrong.
- `silent` works on desktop (#286, #284, #253), and `link` too (#262).
- `icon` can be `null` or an object with sizes; both crashed.
- Messages that your website sends from its own service worker no longer cause errors.
- The options object you pass in is not changed.

**Added**

- `image` (#204), `badge`, `lang`, `dir`, `data`, `renotify` and `timestamp` options.
- `import Push from ...` works without a bundler, and the types are complete (#250, #243, #274).

**Changed**

- Copy the new `serviceWorker.min.js` to your website when you update.
- Internet Explorer, Firefox OS and WebKit browsers from before 2013 are no longer supported.
