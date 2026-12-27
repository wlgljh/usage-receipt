'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8').trimEnd().replaceAll('\r\n', '\n');
const examples = [
  'usage.jsonl',
  'mixed-ttl.json',
  'writes.json',
  'compatible.json',
  'usage.csv',
  'missing.jsonl',
].map((s) => read('examples/' + s));
const rates = JSON.parse(read('examples/ttl-rates.json'));
const snapshot = JSON.parse(read('examples/price-snapshot.json'));
const data = JSON.stringify({ examples, rates, snapshot }).replaceAll('<', '\\u003c');
const app = read('src/app.js').replace('/* BRIEF */', () => read('src/brief.js'));
const js = read('src/ledger.js') + '\n' + read('src/fixture.js') + '\n;(() => {\nconst demo=' + data + ';\n' + app + '\n})();';
const source =
  read('src/shell.html')
    .replace('<!-- BRIEF -->', () => read('src/brief.html').trimStart())
    .replace('/* STYLE */', () => read('src/style.css') + '\n' + read('src/brief.css'))
    .replace('/* SCRIPT */', () => js) + '\n';
const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1 || !scripts[0][1].includes(js)) throw new Error('Unexpected script element.');
const digest = crypto.createHash('sha256').update(scripts[0][1], 'utf8').digest('base64');
const html = source.replace('__CSP_HASH__', digest);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('Wrote index.html (' + Buffer.byteLength(html) + ' bytes).');
