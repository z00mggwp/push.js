/* Push.js service worker: shows what happens to notifications to the page that created them. Serve this file from the
   root of your website. If you already have a service worker, use importScripts('/serviceWorker.min.js') in it. */
(function () {
    'use strict';

    function tell(notification, action) {
        return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (pages) {
            pages.forEach(function (page) {
                page.postMessage({ from: 'push.js', key: notification.data.key, action: action });
            });
            return pages;
        });
    }

    function ours(event) {
        return event.notification.data && event.notification.data.from === 'push.js';
    }

    self.addEventListener('notificationclose', function (event) {
        if (ours(event)) event.waitUntil(tell(event.notification, 'close'));
    });

    self.addEventListener('notificationclick', function (event) {
        if (!ours(event)) return;
        var link = event.notification.data.link;
        event.notification.close();
        event.waitUntil(
            tell(event.notification, 'click')
                .then(function (pages) {
                    var same = function (page) { return page.url.replace(/[/#]+$/, '') === link.replace(/[/#]+$/, ''); };
                    if (!link) return pages.length ? pages[0].focus() : undefined;
                    var open = pages.filter(same)[0];
                    return open ? open.focus() : self.clients.openWindow(link);
                })
                .catch(function () {})
                .then(function () { return tell(event.notification, 'close'); })
        );
    });
})();
