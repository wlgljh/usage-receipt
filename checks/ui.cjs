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
test('format help never prefills an external issue or follows other validation errors', () => {
  const { el, change } = fixture('zh');
  const help = el('formatHelp');
  const link = el('formatRequest');
  assert.ok(help.hidden);
  for (const raw of [
    { id: 'private-placeholder', units: 'other' },
    { input_tokens: 10 },
    { prompt_tokens: 10, input_tokens: 10, output_tokens: 1 },
    { input_tokens: 10, output_tokens: 1, audio_tokens: 8 },
  ]) {
    change('data', JSON.stringify(raw));
    assert.ok(!help.hidden);
    help.open = true;
    assert.doesNotMatch(help.outerHTML, /private-placeholder/);
    assert.equal(link.href, 'https://github.com/wlgljh/usage-receipt/issues/new?template=adapter.yml');
    assert.equal(link.target, '_blank');
    assert.ok(link.relList.contains('noreferrer') && link.relList.contains('noopener'));
  }
  assert.match(help.textContent, /虚构样例/);
  el('language').click();
  assert.ok(help.open && !help.hidden);
  assert.match(help.textContent, /invented examples/);
  for (const raw of ['{', '', '{"api_key":"test"}', '{"input_tokens":0,"output_tokens":10}']) {
    change('data', raw);
    assert.ok(help.hidden && !help.open);
  }
});
test('both suggested formats parse to the same fresh, cached and output counts', () => {
  const { el, change } = fixture('en');
  const { audit } = require('../src/ledger.js');
  const snippets = [...el('formatHelp').querySelectorAll('code')].map((c) => c.textContent);
  assert.equal(snippets.length, 2);
  for (const example of snippets) {
    const { counts } = audit(example);
    assert.deepEqual([counts.input, counts.read, counts.output], [600n, 400n, 100n]);
    assert.equal(Object.values(counts).reduce((a, b) => a + b), 1100n);
    change('data', example);
    assert.ok(el('formatHelp').hidden && el('inputError').hidden);
    assert.equal(el('A-read').value, '');
  }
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
test('cache controls show a change of winner, boundary, flip, language and reset', () => {
  const { el, d, change } = fixture('zh');
  assert.equal(el('cacheScenario').hidden, false);
  assert.equal(el('cacheDifference').textContent, 'B 多花 $2.35');
  assert.match(el('cacheThreshold').textContent, /28,093,024.*94%/);
  el('cacheLink').click();
  assert.equal(d.activeElement, el('keep'));
  change('keep', '94');
  assert.equal(el('cacheDifference').textContent, 'B 少花 $0.23');
  change('keep', '93');
  assert.equal(el('cacheDifference').textContent, 'B 多花 $0.415');
  assert.equal(el('sumB').textContent, 'B  $58.30');
  el('language').click();
  assert.match(el('cacheThreshold').textContent, /at least 28,093,024/);
  assert.equal(el('keepValue').textContent, '93%');
  el('fullCache').click();
  assert.match(el('cacheDifference').textContent, /less by \$4\.10/);
  el('flip').click();
  assert.match(el('cacheThreshold').textContent, /costs more at every/);
  el('clear').click();
  assert.equal(el('cacheScenario').hidden, true);
  assert.equal(el('cacheAmounts').textContent, '');
  assert.equal(el('cacheDifference').textContent, '');
  assert.equal(el('chart').textContent, '');
});

test('a missing simulation-only rate keeps the baseline available', () => {
  const { el, d, change } = fixture('en');
  change(
    'data',
    JSON.stringify({ input_tokens: 3, output_tokens: 0, input_tokens_details: { cached_tokens: 3 } }),
  );
  change('A-read', '1');
  change('B-read', '2');
  assert.equal(el('download').disabled, false);
  assert.equal(el('simulation').hidden, true);
  assert.equal(el('scenarioWarning').hidden, false);
  el('cacheLink').click();
  assert.equal(d.activeElement, el('B-input'));
  change('B-input', '0');
  assert.equal(el('simulation').hidden, false);
  assert.equal(el('keep').value, '100');
  assert.match(el('cacheThreshold').textContent, /last qualifying step is 66%/);
  change('keep', '66');
  assert.match(el('cacheTransfer').textContent, /cached · 1.*fresh input · 2/);
  change('B-read', '0');
  assert.match(el('cacheThreshold').textContent, /matches or beats A at every/);
  change('B-read', 'invalid');
  assert.equal(el('cacheScenario').hidden, true);
  assert.equal(el('cacheTransfer').textContent, '');
});

test('a JSON export includes only aggregate scenario data', async () => {
  const { el, win, change } = fixture('en');
  let saved;
  win.URL.createObjectURL = (b) => {
    saved = b;
    return 'blob:local';
  };
  win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = () => {};
  change(
    'data',
    JSON.stringify({
      model: 'private-model',
      id: 'private-id',
      unrelated: 'private-content',
      usage: { input_tokens: 20, output_tokens: 0, input_tokens_details: { cached_tokens: 10 } },
    }),
  );
  for (const k of ['A-input', 'A-read', 'B-input', 'B-read']) change(k, '2');
  change('keep', '50');
  el('download').click();
  const text = await new Promise((resolve, reject) => {
    const fr = new win.FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsText(saved);
  });
  assert.doesNotMatch(text, /private-/);
  assert.equal(JSON.parse(text).cacheScenario.retainedReadTokens, '5');
  win.close();
});
test('no uncaught script exceptions', () => assert.deepEqual(failures, []));
