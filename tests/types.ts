// Checked with "npm run test:types"; never run.
import Push, { PushOptions } from '..';

const options: PushOptions = { vibrate: [200, 100], silent: true, icon: { x32: 'a.png' }, onClick() { window.focus(); } };
Push.create('Hi', options).then(n => n?.close());
Push.Permission.request().then(() => Push.count().toFixed());
Push.Permission.request(() => {}, () => {});
Push.config({ serviceWorker: '/sw.js', fallback: o => o.title.trim() });
// @ts-expect-error a title is needed
Push.create();
