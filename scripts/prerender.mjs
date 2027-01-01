// Writes the rendered page into dist/index.html so content is available without JavaScript.
import { readFile, writeFile } from 'node:fs/promises';
import { render } from '../node_modules/.prerender/entry-server.js';

const file = new URL('../dist/index.html', import.meta.url);
const html = await readFile(file, 'utf8');
if (!html.includes('<div id="root"></div>')) throw new Error('Prerender target not found in dist/index.html');
await writeFile(file, html.replace('<div id="root"></div>', () => `<div id="root">${render()}</div>`));
console.log('Prerendered dist/index.html');
