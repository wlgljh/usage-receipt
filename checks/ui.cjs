'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JSDOM, VirtualConsole } = require('jsdom');
const css = require('css-tree');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8').trim();
const failures = [];
function fixture(ln = 'zh') {
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => failures.push(e.message));
  const dom = new JSDOM(html, {
    url: 'https://example.invalid/#' + ln,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(win) {
      win.TextEncoder = TextEncoder;
      win.TextDecoder = TextDecoder;
    },
  });
  const win = dom.window,
    d = win.document;
  const el = (id) => d.getElementById(id);
  const change = (id, val, ev = 'input') => {
    el(id).value = val;
    el(id).dispatchEvent(new win.Event(ev, { bubbles: true }));
  };
  return { dom, win, d, el, change };
}
test('single self-contained script enforced by CSP, no external loads', () => {
  const { d, el } = fixture();
  assert.equal(d.scripts.length, 1);
  const sha = crypto.createHash('sha256').update(d.scripts[0].textContent).digest('base64');
  const csp = d.querySelector('meta[http-equiv]').content;
  assert.ok(csp.includes("script-src 'sha256-" + sha + "'"));
  assert.match(csp, /connect-src 'none'/);
  assert.equal(d.querySelectorAll('[src],link[rel=stylesheet],iframe,form,[onclick]').length, 0);
  assert.doesNotMatch(
    d.scripts[0].textContent,
    /\b(fetch|localStorage|sessionStorage|WebSocket|navigator\.sendBeacon|XMLHttpRequest|indexedDB)\b/,
  );
  assert.ok(!el('download').disabled);
  const ids = [...d.querySelectorAll('[id]')].map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const node of d.querySelectorAll('[aria-describedby]'))
    for (const id of node.getAttribute('aria-describedby').split(' ')) assert.ok(el(id));
});
test('CSS has no parse errors and contains narrow-screen rules', () => {
  const { d } = fixture();
  const failures = [];
  const str = d.querySelector('style').textContent;
  const ast = css.parse(str, { onParseError: (e) => failures.push(e.message) });
  assert.deepEqual(failures, []);
  const queries = [];
  css.walk(ast, (el) => {
    if (el.type === 'Atrule' && el.name === 'media') queries.push(css.generate(el.prelude));
  });
  assert.ok(queries.some((q) => q.includes('420px')));
  assert.ok(queries.some((q) => q.includes('reduced-motion')));
});
test('sample → swap → edit → validation → language → reset', () => {
  const { d, el, change } = fixture();
  assert.equal(el('sumA').textContent, 'A  $62.40');
  assert.equal(el('delta').textContent, '−$4.10');
  assert.match(el('summary').textContent, /去重 1/);
  el('flip').click();
  assert.equal(el('delta').textContent, '+$4.10');
  el('flip').click();
  change('A-read', '0.1');
  assert.equal(el('sumA').textContent, 'A  $53.40');
  change('repeat', '0');
  assert.equal(el('ready').hidden, true);
  assert.ok(el('download').disabled);
  change('repeat', '1');
  assert.equal(el('ready').hidden, false);
  change('B-read', '');
  assert.equal(el('B-read').getAttribute('aria-invalid'), 'true');
  assert.ok(el('ready').hidden);
  change('B-read', '0.1');
  assert.equal(el('ready').hidden, false);
  el('language').click();
  assert.equal(d.documentElement.lang, 'en');
  assert.match(el('summary').textContent, /1 duplicate/);
  assert.equal(el('A-read').value, '0.1');
  el('clear').click();
  assert.equal(el('data').value, '');
  assert.ok(el('download').disabled);
  assert.equal(d.activeElement.id, 'data');
});
test('all example paths have exact charges and labeled inputs in both languages', () => {
  for (const lang of ['en', 'zh']) {
    const { el, d, change } = fixture(lang);
    for (const [index, total] of ['62.40', '0.0427', '0.0332', '0.00266'].entries()) {
      change('samples', String(index), 'change');
      assert.equal(el('sumA').textContent, 'A  $' + total);
      for (const input of d.querySelectorAll('input:not([hidden]),textarea,select')) {
        assert.ok(input.getAttribute('aria-label') || input.labels.length > 0, input.id);
      }
      assert.equal(el('download').disabled, false);
      assert.equal([...d.querySelectorAll('#items .line')].length, [3, 5, 5, 3][index]);
    }
    assert.match(el('pricingNote').textContent, /2026/);
  }
});
test('manual import is not priced silently with sample rates', () => {
  const { el, change, d } = fixture('en');
  const sample = {
    id: '<img src=x>',
    model: '<script>',
    usage: { input_tokens: 1000, output_tokens: 0 },
  };
  change('data', JSON.stringify(sample));
  assert.equal(el('A-input').value, '');
  assert.ok(el('download').disabled);
  assert.equal(el('repeat').value, '1');
  change('A-input', '1');
  change('B-input', '2');
  assert.equal(el('sumA').textContent, 'A  $0.001');
  assert.equal(d.querySelectorAll('img').length, 0);
  assert.doesNotMatch(el('summary').textContent, /img|script/i);
  change('data', JSON.stringify([sample, { ...sample, usage: { input_tokens: 3, output_tokens: 0 } }]));
  assert.match(el('inputError').textContent, /Row 2/);
  assert.ok(el('download').disabled);
  change('data', '{"api_key":"test","input_tokens":1,"output_tokens":2}');
  assert.equal(el('data').value, '');
  assert.match(el('inputError').textContent, /credential/);
});
test('anonymous rows are gated and new paste needs confirmation again', () => {
  const { el, change } = fixture('en');
  const input = JSON.stringify(Array(2).fill({ input_tokens: 5, output_tokens: 0 }));
  change('data', input);
  assert.ok(!el('anon').hidden);
  el('distinct').click();
  change('A-input', '0');
  change('B-input', '3');
  assert.equal(el('sumA').textContent, 'A  $0.00');
  assert.equal(el('sumB').textContent, 'B  $0.00003');
  assert.doesNotMatch(el('savings').textContent, /Infinity|NaN/);
  change('data', input);
  assert.ok(!el('distinct').checked);
  assert.ok(el('download').disabled);
});
test('zero workload and free token prices do not cause infinite percentages', () => {
  const { el, change } = fixture('en');
  change('data', JSON.stringify({ input_tokens: 0, output_tokens: 0 }));
  assert.equal(el('delta').textContent, '$0.00');
  assert.match(el('savings').textContent, /same/);
});
test('editing one sample rate cannot carry other fictional rates into the user batch', () => {
  const { el, change } = fixture('zh');
  change('A-read', '8');
  const input = (model) => JSON.stringify({ model, input_tokens: 5, output_tokens: 0 });
  change('data', input('alpha'));
  assert.ok(el('download').disabled);
  for (const id of ['A-read', 'A-input', 'B-read', 'B-input']) assert.equal(el(id).value, '');
  change('A-input', '1');
  change('B-input', '2');
  assert.ok(!el('download').disabled);
  change('data', input('beta'));
  assert.ok(el('download').disabled);
});
test('no uncaught script exceptions', () => assert.deepEqual(failures, []));
