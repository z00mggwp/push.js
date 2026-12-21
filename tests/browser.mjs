// Runs the original Jasmine tests (tests/push.tests.js) in a real browser: Chrome or Edge.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const browser = [
    process.env.BROWSER_PATH,
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && existsSync(p));
if (!browser) throw new Error('needs Chrome or Edge; set BROWSER_PATH');

const jasmine = 'node_modules/jasmine-core/lib/jasmine-core/';
const page = `<!doctype html><title>tests</title><script src="/${jasmine}jasmine.js"></script><script>
window.jasmine = jasmineRequire.core(jasmineRequire);
const env = jasmine.getEnv({ suppressLoadErrors: true });
Object.assign(window, jasmineRequire.interface(jasmine, env));
const results = [];
env.addReporter({ specDone: r => results.push([r.status, r.fullName, r.failedExpectations.map(f => f.message)]), jasmineDone: () => fetch('/done', { method: 'POST', body: JSON.stringify(results) }) });
env.configure({ random: false });
</script><script src="/node_modules/platform/platform.js"></script><script src="/bin/push.min.js"></script><script src="/tests/push.tests.js"></script><script>onload = () => env.execute()</script>`;

const profile = mkdtempSync(join(tmpdir(), 'push-'));
const server = createServer((req, res) => {
    if (req.method === 'POST') {
        let body = '';
        req.on('data', d => (body += d)).on('end', () => (res.end(), finish(JSON.parse(body))));
        return;
    }
    const file = req.url.slice(1).split('?')[0];
    if (file.includes('..') || (file && !existsSync(file))) return void res.writeHead(404).end();
    res.setHeader('content-type', file ? 'text/javascript' : 'text/html');
    res.end(file ? readFileSync(file) : page);
}).listen(0, '127.0.0.1', () => {
    child = spawn(browser, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', `--user-data-dir=${profile}`, `http://localhost:${server.address().port}/`], { stdio: 'ignore' });
});
let child;
const timer = setTimeout(() => finish(null), 60_000);

function finish(results) {
    clearTimeout(timer);
    child.once('exit', () => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} });
    child.kill();
    server.close();
    server.closeAllConnections();
    const failed = results?.filter(r => r[0] === 'failed') ?? [];
    for (const [, name, messages] of failed) console.log('FAILED', name, messages);
    const passed = results?.filter(r => r[0] === 'passed').length ?? 0;
    console.log(results ? `browser: ${passed} passed, ${failed.length} failed, ${results.length - passed - failed.length} for other browsers` : 'browser: no answer after 60 seconds');
    process.exitCode = passed && !failed.length ? 0 : 1;
}
