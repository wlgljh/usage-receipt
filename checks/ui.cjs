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
    usage: { input_tokens: 1000, output_tokens: 0, cache_read_input_tokens: 0 },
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
    assert.equal(
      Object.values(counts).reduce((a, b) => a + b),
      1100n,
    );
    change('data', example);
    assert.ok(el('formatHelp').hidden && el('inputError').hidden);
    assert.equal(el('A-read').value, '');
  }
});
test('anonymous rows are gated and new paste needs confirmation again', () => {
  const { el, change } = fixture('en');
  const input = JSON.stringify(
    Array(2).fill({ input_tokens: 5, output_tokens: 0, cache_read_input_tokens: 0 }),
  );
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
  change('data', JSON.stringify({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0 }));
  assert.equal(el('delta').textContent, '$0.00');
  assert.match(el('savings').textContent, /same/);
});
test('editing one sample rate cannot carry other fictional rates into the user batch', () => {
  const { el, change } = fixture('zh');
  change('A-read', '8');
  const input = (model) =>
    JSON.stringify({ model, input_tokens: 5, output_tokens: 0, cache_read_input_tokens: 0 });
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
test('CSV example shows the per-batch equation and survives translation, repeats and reset', () => {
  const { el, change, win } = fixture('zh');
  change('samples', '4', 'change');
  assert.equal(el('delta').textContent, '−$4.10');
  assert.equal(el('tableCheck').hidden, false);
  assert.match(el('basis').textContent, /输入总量含缓存读写.*合计一致/);
  assert.match(el('equation').textContent, /44,000 − 30,000 − 0 = 14,000/);
  change('repeat', '3');
  assert.equal(el('n-input').textContent, '42,000');
  el('language').click();
  assert.match(el('equation').textContent, /14,000.*before repeats/);
  el('clear').click();
  assert.ok(el('tableCheck').hidden);
  assert.equal(el('basis').textContent + el('equation').textContent, '');
  assert.equal(el('download').disabled, true);
  win.close();
});
test('pasted spreadsheet cells never inherit sample rates and invalid totals block a stale export', () => {
  const { el, change, win } = fixture('en');
  const table = '请求编号\t普通输入\t缓存读取\t输出\t写入1小时\t总用量\nabc\t12\t30\t11\t7\t60';
  change('data', table);
  assert.match(el('equation').textContent, /12 \+ 30 \+ 7 = 49/);
  assert.ok(el('download').disabled);
  assert.equal(el('repeat').value, '1');
  for (const side of ['A', 'B'])
    for (const k of ['input', 'read', 'write1h', 'output']) {
      assert.equal(el(side + '-' + k).value, '');
      change(side + '-' + k, '1.35');
    }
  assert.ok(!el('download').disabled);
  change('data', table.slice(0, -2) + '59');
  assert.ok(el('download').disabled && el('tableCheck').hidden);
  assert.match(el('inputError').textContent, /Row 2.*total/);
  assert.equal(el('chart').textContent, '');
  change('data', 'fresh_input,output,cache_read,api_key\n1,0,0,Fictional');
  assert.equal(el('data').value, '');
  assert.match(el('inputError').textContent, /credential/);
  win.close();
});
test('both language templates round-trip independently of private edits or the active price sheet', async () => {
  const { el, win, change } = fixture('zh');
  const { audit } = require('../src/ledger.js');
  const input = '请求编号,普通输入,缓存读取,输出,模型\nprivate-id,13,88,10,private-name';
  change('data', input);
  el('tableHelp').open = true;
  assert.match(el('basis').textContent, /未附合计列/);
  let saved, filename;
  win.URL.createObjectURL = (b) => {
    saved = b;
    return 'blob:local';
  };
  win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = function () {
    filename = this.download;
  };
  for (const lang of ['zh', 'en']) {
    if (lang === 'en') el('language').click();
    assert.ok(el('tableHelp').open);
    for (const id of ['csvAll', 'csvFresh']) {
      el(id).click();
      assert.match(filename, /^(fresh|total)-input\.csv$/);
      const ab = await new Promise((resolve, reject) => {
        const fr = new win.FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = reject;
        fr.readAsArrayBuffer(saved);
      });
      const bytes = Buffer.from(ab);
      assert.deepEqual([...bytes.slice(0, 3)], [239, 187, 191]);
      const text = bytes.toString('utf8');
      assert.doesNotMatch(text, /private-/);
      assert.match(text, lang === 'zh' ? /请求编号/ : /total_tokens/);
      const r = audit(text);
      assert.deepEqual([r.counts.input, r.counts.read, r.counts.output], [600n, 400n, 100n]);
      assert.equal(r.tableBasis, id === 'csvAll' ? 'total_input' : 'fresh_input');
      assert.equal(r.checkedTotals, true);
      assert.equal(el('data').value, input);
    }
    assert.doesNotMatch(el('tableHelp').outerHTML, /private-/);
    for (const a of el('tableHelp').querySelectorAll('a')) {
      assert.equal(a.hostname, 'github.com');
      assert.ok(a.relList.contains('noreferrer') && a.relList.contains('noopener'));
      assert.doesNotMatch(a.href, /private-/);
    }
  }
  win.close();
});
test('ambiguous headers fail visibly and cannot be mistaken for an input count', () => {
  const { el, change, win } = fixture('zh');
  change('data', '普通输入,输入总量,缓存读取,输出\n1,2,1,4');
  assert.match(el('inputError').textContent, /只保留一列/);
  assert.ok(el('download').disabled);
  el('language').click();
  assert.match(el('inputError').textContent, /exactly one input column/);
  change('data', 'total_input,cache_read,output,private-name\n0,0,1,private-data');
  assert.doesNotMatch(el('inputError').textContent, /private/);
  win.close();
});
test('table links start in the requested language and accept no input in the URL', () => {
  for (const lang of ['en', 'zh']) {
    const { win, d, el } = fixture(lang + '/csv');
    assert.ok(d.documentElement.lang.startsWith(lang));
    assert.equal(el('samples').value, '4');
    assert.equal(el('delta').textContent, '−$4.10');
    assert.ok(!el('tableCheck').hidden);
    win.close();
  }
  const { el, win } = fixture('en/csv/private-marker');
  assert.equal(el('samples').value, '0');
  assert.doesNotMatch(el('data').value, /private-marker/);
  win.close();
});
test('switching ranges works at either side of the tie and remains keyboard reachable', () => {
  for (const lang of ['en', 'zh']) {
    const { d, el, win, change } = fixture(lang + '/missing');
    assert.equal(el('samples').value, '5');
    assert.ok(!el('missingPanel').hidden && !el('windowResult').hidden);
    assert.ok(el('ready').hidden && el('cacheScenario').hidden && el('basisConsent').hidden);
    assert.match(el('missingLabel').textContent, /3/);
    assert.match(el('windowTitle').textContent, /9,000/);
    assert.equal(el('n-input').textContent, '10,000,000 → 6,000,000');
    assert.equal(el('n-read').textContent, '6,000,000 → 10,000,000');
    assert.equal(el('tokens').textContent, '17,900,000');
    assert.equal(el('m-A-input').textContent, '$20.00 → $12.00');
    assert.equal(el('m-B-read').textContent, '$0.60 → $1.00');
    assert.equal(el('sumA').textContent, 'A  $37.60 → $31.20');
    assert.equal(el('sumB').textContent, 'B  $39.25 → $30.65');
    assert.equal(el('windowBands').children.length, 3);
    for (const [i, delta] of ['+$0.00055', '$0.00', '−$0.00055'].entries()) {
      const button = el('windowBands').children[i];
      assert.equal(button.tagName, 'BUTTON');
      assert.match(button.getAttribute('aria-label'), /8,999|9,00[01]/);
      button.click();
      assert.equal(d.activeElement.id, 'backToRange');
      assert.equal(el('readTotal').value, String(8999 + i));
      assert.equal(el('delta').textContent, delta);
      assert.ok(el('windowResult').hidden && !el('ready').hidden);
      assert.equal(el('windowBands').textContent, '');
      assert.ok(!el('cacheScenario').hidden);
      assert.equal(el('keep').value, '100');
      assert.match(el('project').textContent, lang === 'zh' ? /假设/ : /Assuming/);
      change('keep', '35');
      el('backToRange').click();
      assert.equal(d.activeElement.id, 'windowTitle');
      assert.ok(el('cacheScenario').hidden && el('ready').hidden && !el('windowResult').hidden);
      assert.equal(el('cacheAmounts').textContent + el('delta').textContent, '');
    }
    el('flip').click();
    assert.match(el('windowBands').children[0].textContent, /B/);
    assert.match(el('windowBands').children[2].textContent, /A/);
    el('highReading').click();
    assert.equal(el('readTotal').value, '10000');
    assert.equal(el('sumB').textContent, 'B  $31.20');
    el('language').click();
    change('repeat', '10');
    assert.equal(el('readTotal').value, '10000');
    assert.equal(el('n-read').textContent, '100,000');
    el('lowReading').click();
    assert.equal(el('readTotal').value, '6000');
    el('resetReading').click();
    assert.equal(el('readTotal').value, '');
    assert.equal(d.activeElement.id, 'readTotal');
    assert.ok(!el('windowResult').hidden);
    win.close();
  }
});

test('invalid or unsupported states clear the old receipt and disable downloads', () => {
  const { el, win, change } = fixture('zh/missing');
  for (const bad of ['5999', '10001', '-3', '1e4', '0.5', '08', '6,000', 'untrusted-marker']) {
    change('readTotal', bad);
    assert.ok(el('download').disabled);
    assert.ok(el('windowResult').hidden && el('ready').hidden && el('cacheScenario').hidden);
    assert.match(el('missingError').textContent, /6,000–10,000/);
    assert.doesNotMatch(el('announce').textContent, /untrusted-marker/);
    assert.equal(el('readTotal').getAttribute('aria-invalid'), 'true');
    assert.equal(el('sumB').textContent, 'B  —');
    assert.equal(el('windowBills').textContent, '');
  }
  change('readTotal', '');
  assert.ok(!el('download').disabled && el('missingError').hidden);
  for (const [field, value] of [
    ['B-read', '0.1'],
    ['A-input', '2'],
    ['repeat', '1000'],
  ]) {
    change(field, '');
    assert.ok(el('windowResult').hidden && el('download').disabled);
    assert.equal(el(field).getAttribute('aria-invalid'), 'true');
    change(field, value);
    assert.ok(!el('windowResult').hidden && !el('download').disabled);
  }
  el('highReading').click();
  change('samples', '4', 'change');
  assert.equal(el('readTotal').value, '');
  assert.equal(el('delta').textContent, '−$4.10');
  assert.ok(el('missingPanel').hidden && el('windowTableHint').hidden);
  change('samples', '5', 'change');
  change('data', 'not a receipt');
  assert.ok(el('missingPanel').hidden && el('download').disabled);
  assert.equal(el('missingLabel').textContent + el('windowTitle').textContent, '');
  el('clear').click();
  assert.equal(el('windowBands').childElementCount, 0);
  win.close();
});

test('bare input is never capped until confirmed and a new batch forgets that decision', () => {
  const { el, win, change } = fixture('en');
  const row = { input_tokens: 20, output_tokens: 0 };
  change('data', JSON.stringify(row));
  assert.ok(!el('basisConsent').hidden && !el('inclusive').checked);
  assert.ok(el('highReading').hidden && el('download').disabled);
  assert.match(el('hold').textContent, /input_tokens/);
  change('readTotal', '4');
  assert.ok(!el('missingError').hidden);
  el('inclusive').click();
  assert.equal(el('readTotal').value, '');
  for (const side of ['A', 'B']) {
    change(side + '-input', '2');
    change(side + '-read', '1');
  }
  assert.match(el('windowTitle').textContent, /Equal cost/);
  assert.match(el('project').textContent, /Assuming/);
  el('highReading').click();
  assert.equal(el('readTotal').value, '20');
  assert.equal(el('n-input').textContent, '0');
  el('language').click();
  assert.ok(el('inclusive').checked);
  assert.match(el('project').textContent, /假设输入/);
  change('data', JSON.stringify({ ...row, type: 'message' }));
  assert.ok(!el('inclusive').checked && el('basisConsent').hidden);
  assert.ok(el('download').disabled && el('highReading').hidden);
  assert.match(el('missingHint').textContent, /cache_read_input_tokens/);
  el('lowReading').click();
  assert.equal(el('readTotal').value, '0');
  assert.equal(el('n-input').textContent, '20');
  assert.ok(!el('download').disabled && el('cacheScenario').hidden);
  change('data', JSON.stringify([row, row]));
  assert.ok(el('missingPanel').hidden);
  el('distinct').click();
  el('inclusive').click();
  el('highReading').click();
  assert.equal(el('readTotal').value, '40');
  el('distinct').click();
  assert.equal(el('readTotal').value, '');
  assert.ok(el('download').disabled && !el('inclusive').checked);
  win.close();
});

test('conditional reports export assumptions without identifiers or contents', async () => {
  const { el, win, change } = fixture('en/missing');
  let saved;
  win.URL.createObjectURL = (blob) => {
    saved = blob;
    return 'blob:local';
  };
  win.URL.revokeObjectURL = () => {};
  win.HTMLAnchorElement.prototype.click = () => {};
  const download = async () => {
    saved = null;
    el('download').click();
    assert.ok(saved);
    const txt = await new Promise((resolve, reject) => {
      const fr = new win.FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(fr.error);
      fr.readAsText(saved);
    });
    assert.doesNotMatch(txt, /private-|prompt_tokens|"first"|\\.jsonl/);
    return JSON.parse(txt);
  };
  const demo = await download();
  assert.equal(demo.format, 'usage-cache-window/1');
  assert.equal(demo.exampleUsage, true);
  assert.equal(demo.bands[1].from, '9000');
  change(
    'data',
    JSON.stringify({
      id: 'private-id',
      model: 'private-name',
      note: 'private-data',
      input_tokens: 60,
      output_tokens: 0,
    }),
  );
  el('inclusive').click();
  for (const side of ['A', 'B']) {
    change(side + '-input', '1.5');
    change(side + '-read', '0.01');
  }
  const bounded = await download();
  assert.equal(bounded.low.cacheAssumption.assumedInclusive, true);
  assert.equal(bounded.high.cacheAssumption.totalPerBatch, '60');
  assert.equal(bounded.exampleUsage, false);
  assert.equal(bounded.cacheScenario, undefined);
  assert.equal(bounded.rateSource, 'manual');
  change('readTotal', '30');
  change('keep', '50');
  const conditional = await download();
  assert.equal(conditional.format, 'usage-receipt/1');
  assert.equal(conditional.cacheAssumption.totalPerBatch, '30');
  assert.equal(conditional.cacheScenario.retainedReadTokens, '15');
  assert.equal(conditional.bands, undefined);
  change('readTotal', '61');
  assert.ok(el('download').disabled);
  saved = null;
  el('download').dispatchEvent(new win.Event('click'));
  assert.equal(saved, null);
  win.close();
});
test('print prices use billed rates from either endpoint and omit unvalidated values', () => {
  const { el, win, change } = fixture('zh/missing');
  change('data', JSON.stringify({ prompt_tokens: 2, completion_tokens: 0 }));
  for (const side of ['A', 'B']) {
    change(side + '-input', '9999999.999999999');
    change(side + '-read', '0.000000001');
    change(side + '-output', 'unused-marker');
  }
  assert.equal(el('p-A-input').textContent, '9999999.999999999');
  assert.equal(el('p-B-read').textContent, '0.000000001');
  assert.equal(el('p-B-output').textContent, '—');
  el('highReading').click();
  assert.equal(el('p-A-input').textContent, '—');
  change('B-read', 'invalid-marker');
  assert.equal(el('p-B-read').textContent, '—');
  win.close();
});
test('no uncaught script exceptions', () => assert.deepEqual(failures, []));
