import { build } from 'esbuild'; import fs from 'node:fs';
const one = async (o) => (await build({ bundle: true, minify: true, write: false, logLevel: 'warning', target: 'es2021', legalComments: 'none', ...o })).outputFiles[0].text;
const worker = await one({ entryPoints: ['src/worker.js'], format: 'iife' });
const js = await one({ entryPoints: ['src/main.js'], format: 'iife', define: { __WORKER__: JSON.stringify(worker) } });
const css = await one({ entryPoints: ['src/style.css'], loader: { '.woff2': 'dataurl', '.woff': 'empty' } });
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', fs.readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script')));
await build({ entryPoints: ['src/server.js'], bundle: true, platform: 'node', format: 'cjs', outfile: 'dist/server.cjs', logLevel: 'warning', external: ['bufferutil', 'utf-8-validate'] });
console.log('built', (fs.statSync('dist/index.html').size / 1024).toFixed(0), 'KB');
