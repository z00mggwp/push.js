// Builds bin/: push.js and push.min.js for <script> and require(), push.mjs for import, and the service worker.
import { build } from 'esbuild';

const banner = { js: '/*! Push 2.0.0 | MIT license | (c) Tyler Nickerson and contributors | github.com/z00mggwp/push.js */' };
const common = { entryPoints: ['src/index.js'], bundle: true, target: 'es2018', banner, sourcemap: true, logLevel: 'info' };
const script = {
    ...common,
    format: 'iife',
    globalName: 'Push',
    // Push itself, not { default: Push }, as in version 1
    footer: { js: 'Push=Push.default;if(typeof module==="object"&&module.exports)module.exports=Push;else if(typeof define==="function"&&define.amd)define([],function(){return Push});' }
};
await build({ ...script, outfile: 'bin/push.js' });
await build({ ...script, outfile: 'bin/push.min.js', minify: true });
await build({ ...common, format: 'esm', outfile: 'bin/push.mjs' });
await build({ entryPoints: ['src/serviceWorker.js'], outfile: 'bin/serviceWorker.min.js', minify: true, sourcemap: true, target: 'es2018', logLevel: 'info' });
