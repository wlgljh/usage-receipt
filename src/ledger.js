/* Usage Receipt • public API usage, integer arithmetic, no I/O. */
'use strict';
const Receipt = (() => {
  const keys = Object.freeze([
    'input',
    'read',
    'output',
    'write5m',
    'write1h',
    'write30m',
    'write12h',
    'writeOther',
  ]);
  const maxSize = 4 * 1024 * 1024;
  const maxRows = 20000;
  const own = (object, key) => Object.hasOwn(object, key);
  const object = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
  const zeroes = () => Object.fromEntries(keys.map((k) => [k, 0n]));
  class Validation extends Error {
    constructor(code, row = 0, field = '') {
      super([code, row || '', field].filter(Boolean).join(' '));
      Object.assign(this, { code, row, field });
    }
  }

  // Never include input text, request identifiers or file names in errors.
  function readRecords(text) {
    if (typeof text !== 'string' || !text.trim()) throw new Validation('empty');
    if (text.length > maxSize || new TextEncoder().encode(text).length > maxSize)
      throw new Validation('large');
    const raw = text.replace(/^\uFEFF/, '');
    if (
      /(?:\bsk-[a-zA-Z0-9_-]{14,}|\bbearer\s+[a-zA-Z0-9_.-]{8,}|"(?:api[-_]?key|authorization|x-api-key|access_token|cookie|client_secret)"\s*:)/i.test(
        raw,
      )
    )
      throw new Validation('secret');
    const input = raw.trim();
    // Check the untrimmed line: an initial tab is an empty cell, not whitespace.
    if (!input.startsWith('{') && !input.startsWith('[')) {
      const header = raw.match(/^[^\r\n]*\S[^\r\n]*$/m)?.[0] || '';
      if (/[,\t]/.test(header)) return tableRecords(raw, header);
    }
    let data;
    try {
      data = JSON.parse(input);
    } catch {
      if (!input.includes('\n') || input.startsWith('[')) throw new Validation('json', 1);
      const rows = [];
      const lines = raw.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        try {
          rows.push({ value: JSON.parse(lines[i]), row: i + 1 });
        } catch {
          throw new Validation('json', i + 1);
        }
        if (rows.length > maxRows) throw new Validation('rows');
      }
      return rows;
    }
    const list = Array.isArray(data) ? data : [data];
    if (!list.length) throw new Validation('empty');
    if (list.length > maxRows) throw new Validation('rows');
    return list.map((value, i) => ({ value, row: i + 1 }));
  }

  // Explicit headers distinguish total input from input already net of cache.
  // No vendor conventions are inferred. Unknown columns might be billable.
  const columns = new Map(
    [
      ['id', '请求编号'],
      ['model', '模型'],
      ['total_input', '输入总量'],
      ['fresh_input', '普通输入'],
      ['cache_read', '缓存读取'],
      ['output', '输出'],
      ['write5m', '写入5分钟'],
      ['write1h', '写入1小时'],
      ['write30m', '写入30分钟'],
      ['write12h', '写入12小时'],
      ['write_other', '其他写入'],
      ['total_tokens', '总用量'],
    ].flatMap(([key, label]) => [
      [key, key],
      [label, key],
    ]),
  );

  function cells(line, sep, row) {
    const fail = () => {
      throw new Validation('tableSyntax', row);
    };
    if (line.length > 8192 || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(line)) fail();
    let i = 0;
    const values = [];
    while (true) {
      let part = '';
      if (line[i] === '"') {
        i++;
        while (true) {
          const quote = line.indexOf('"', i);
          if (quote < 0) fail();
          part += line.slice(i, quote);
          i = quote + 1;
          if (line[i] !== '"') break;
          part += '"';
          i++;
        }
        if (i < line.length && line[i] !== sep) fail();
      } else {
        const start = i;
        while (i < line.length && line[i] !== sep) {
          if (line[i] === '"' || line[i] === '\t') fail();
          i++;
        }
        part = line.slice(start, i);
      }
      values.push(part);
      if (values.length > 12) fail();
      if (i === line.length) return values;
      i++;
    }
  }

  function tableRecords(raw, header) {
    const sep = header.includes('\t') ? '\t' : ',';
    const rows = [];
    let names,
      basis,
      row = 0;
    for (const part of raw.matchAll(/([^\r\n]*)(?:\r\n|[\r\n]|$)/g)) {
      row++;
      const line = part[1];
      if (!line.trim() && !line.includes(sep)) continue;
      const cols = cells(line, sep, row);
      if (!names) {
        names = cols.map((s) => s.trim().toLowerCase());
        if (
          names.some((k) =>
            /^(?:api[-_ ]?key|authorization|x-api-key|access_token|cookie|client_secret|password|密钥|密码)$/i.test(
              k,
            ),
          )
        )
          throw new Validation('secret');
        names = names.map((k) => columns.get(k));
        if (names.includes(undefined) || new Set(names).size !== names.length)
          throw new Validation('tableColumns', row);
        if (names.includes('total_input') === names.includes('fresh_input'))
          throw new Validation('tableBasis', row);
        for (const key of ['cache_read', 'output'])
          if (!names.includes(key)) throw new Validation('tableRequired', row, key);
        basis = names.includes('total_input') ? 'total_input' : 'fresh_input';
        continue;
      }
      if (rows.length >= maxRows) throw new Validation('rows');
      if (cols.length !== names.length) throw new Validation('tableWidth', row);
      const fields = new Map(names.map((k, i) => [k, cols[i]]));
      const word = (k, limit) => {
        const s = fields.get(k);
        if (s === undefined || s === '') return '';
        if (s.trim() !== s || s.length > limit || /[\t\uFEFF]/.test(s))
          throw new Validation('record', row, k);
        return s;
      };
      const number = (k) => {
        if (!fields.has(k)) return 0n;
        const s = fields.get(k).trim();
        if (!/^(?:0|[1-9][0-9]{0,15})$/.test(s) || !Number.isSafeInteger(Number(s)))
          throw new Validation('count', row, k);
        return BigInt(s);
      };
      const v = zeroes();
      v.read = number('cache_read');
      v.output = number('output');
      v.writeOther = number('write_other');
      let cached = v.read + v.writeOther;
      for (const k of ['write5m', 'write1h', 'write30m', 'write12h']) {
        v[k] = number(k);
        cached += v[k];
      }
      v.input = number(basis) - (basis === 'total_input' ? cached : 0n);
      if (v.input < 0n) throw new Validation('overflow', row);
      if (fields.has('total_tokens') && number('total_tokens') !== v.input + cached + v.output)
        throw new Validation('total', row, 'total_tokens');
      rows.push({
        row,
        basis,
        hasTotal: fields.has('total_tokens'),
        entry: { id: word('id', 512) || null, model: word('model', 256), v },
      });
    }
    if (!rows.length) throw new Validation('tableEmpty');
    return rows;
  }

  function normalize(value, row) {
    const fail = (code, field) => {
      throw new Validation(code, row, field);
    };
    if (!object(value)) fail('record');
    const completed = value.type === 'response.completed';
    if (completed) {
      if (!object(value.response)) fail('record', 'response');
      value = value.response;
    }
    if (
      (value.status != null && value.status !== 'completed') ||
      value.error ||
      (value.type && !['response', 'message'].includes(value.type)) ||
      value.object === 'chat.completion.chunk' ||
      value.stream === true
    )
      fail('partial');
    const usage = own(value, 'usage') ? value.usage : value;
    if (!object(usage)) fail('record', 'usage');
    const id = value.id ?? value.request_id ?? null;
    const model = value.model ?? '';
    if (id !== null && (typeof id !== 'string' || !id.trim() || id.length > 512)) fail('record', 'id');
    if (typeof model !== 'string' || model.length > 256 || (model && !model.trim())) fail('record', 'model');

    function count(obj, k, required = false) {
      if (!own(obj, k)) {
        if (required) fail('missing', k);
        return 0n;
      }
      const n = obj[k];
      if (!Number.isSafeInteger(n) || n < 0) fail('count', k);
      return BigInt(n);
    }
    function sub(obj, k) {
      if (obj[k] == null) return {};
      if (!object(obj[k])) fail('record', k);
      return obj[k];
    }
    function unpriced(obj, fields) {
      for (const k of fields) if (obj[k] != null && obj[k] !== 0) fail('unsupported', k);
    }
    function writes(obj, total, details, shortKey, longKey, shortBucket, longBucket) {
      const split = sub(obj, details);
      const totalCount = count(obj, total);
      const short = count(split, shortKey),
        long = count(split, longKey);
      if (Object.entries(split).some(([k, v]) => k !== shortKey && k !== longKey && v !== 0))
        fail('unsupported', details);
      const splitPresent = own(split, shortKey) || own(split, longKey);
      if (own(obj, total) && splitPresent && totalCount !== short + long) fail('split', total);
      if (!splitPresent) v.writeOther = totalCount;
      else {
        v[shortBucket] = short;
        v[longBucket] = long;
      }
      return splitPresent ? short + long : totalCount;
    }
    const v = zeroes();
    const chat = own(usage, 'prompt_tokens') || own(usage, 'completion_tokens');
    const responses = own(usage, 'input_tokens') || own(usage, 'output_tokens');
    const anthropic =
      value.type === 'message' ||
      ['cache_creation_input_tokens', 'cache_read_input_tokens', 'cache_creation'].some((k) => own(usage, k));
    let gap;
    if ((chat && (responses || anthropic)) || (anthropic && own(usage, 'input_tokens_details')))
      fail('ambiguous');
    if (!chat && !responses) fail('record', 'usage');
    unpriced(usage, [
      'audio_tokens',
      'image_tokens',
      'search_queries',
      'cached_tokens',
      'cache_write_tokens',
      'cache_creation_tokens',
      'input_audio_tokens',
      'output_audio_tokens',
      'cache_read_tokens',
    ]);
    const server = sub(usage, 'server_tool_use');
    if (Object.values(server).some((n) => n != null && n !== 0)) fail('unsupported', 'server_tool_use');
    if (Array.isArray(usage.iterations) && usage.iterations.length > 1) fail('unsupported', 'iterations');
    if (value.service_tier && !['default', 'standard', 'auto'].includes(value.service_tier))
      fail('unsupported', 'service_tier');
    const input = count(usage, chat ? 'prompt_tokens' : 'input_tokens', true);
    v.output = count(usage, chat ? 'completion_tokens' : 'output_tokens', true);
    if (anthropic) {
      if (
        own(usage, 'prompt_cache_hit_tokens') ||
        own(usage, 'prompt_cache_miss_tokens') ||
        own(usage, 'prompt_tokens_details') ||
        completed ||
        value.object === 'response' ||
        value.type === 'response'
      )
        fail('ambiguous');
      v.input = input;
      if (usage.cache_read_input_tokens == null) gap = 'separate';
      else v.read = count(usage, 'cache_read_input_tokens');
      writes(
        usage,
        'cache_creation_input_tokens',
        'cache_creation',
        'ephemeral_5m_input_tokens',
        'ephemeral_1h_input_tokens',
        'write5m',
        'write1h',
      );
    } else {
      const detail = sub(usage, chat ? 'prompt_tokens_details' : 'input_tokens_details');
      const out = sub(usage, chat ? 'completion_tokens_details' : 'output_tokens_details');
      if ((chat && own(usage, 'input_tokens_details')) || (!chat && own(usage, 'prompt_tokens_details')))
        fail('ambiguous');
      for (const part of [detail, out]) unpriced(part, ['audio_tokens', 'image_tokens', 'video_tokens']);
      if (count(out, 'reasoning_tokens') > v.output) fail('total', 'reasoning_tokens');
      let known = detail.cached_tokens != null;
      if (known) v.read = count(detail, 'cached_tokens');
      if (usage.prompt_cache_hit_tokens != null) {
        const hits = count(usage, 'prompt_cache_hit_tokens');
        if (known && hits !== v.read) fail('total', 'prompt_cache_hit_tokens');
        v.read = hits;
        known = true;
      }
      // For compatible hit/miss counters, hits + misses must equal the entire input.
      if (usage.prompt_cache_miss_tokens != null) {
        const misses = count(usage, 'prompt_cache_miss_tokens');
        if (misses > input || (known && misses + v.read !== input)) fail('total', 'prompt_cache_miss_tokens');
        v.read = input - misses;
        known = true;
      }
      const written = writes(
        detail,
        'cache_write_tokens',
        'cache_write_tokens_details',
        'ttl_30m_tokens',
        'ttl_12h_tokens',
        'write30m',
        'write12h',
      );
      if (v.read + written > input) fail('overflow');
      v.input = input - v.read - written;
      if (!known) {
        const inclusive =
          chat ||
          completed ||
          own(usage, 'input_tokens_details') ||
          value.type === 'response' ||
          value.object === 'response';
        if (!inclusive) gap = 'unspecified';
        else if (v.input !== 0n) gap = 'inclusive';
      }
      if (own(usage, 'total_tokens') && count(usage, 'total_tokens') !== input + v.output)
        fail('total', 'total_tokens');
    }
    return { id, model, v, gap };
  }

  function audit(text, { distinct = false } = {}) {
    const records = readRecords(text);
    const seen = new Map();
    const counts = zeroes();
    const missing = { rows: 0, first: [], capacity: 0n, separate: 0, unspecified: 0 };
    let model,
      missingIds = 0,
      duplicates = 0,
      requests = 0;
    for (const { entry, value, row } of records) {
      const item = entry ?? normalize(value, row);
      if (model === undefined) model = item.model;
      if (item.model !== model) throw new Validation('mixed', row, 'model');
      if (item.id === null) {
        if (records.length > 1 && !distinct) throw new Validation('noid', row);
        missingIds++;
      } else {
        const before = seen.get(item.id);
        if (before) {
          if (item.gap !== before.gap || keys.some((k) => before.v[k] !== item.v[k]))
            throw new Validation('conflict', row);
          duplicates++;
          continue;
        }
        seen.set(item.id, { gap: item.gap, v: item.v });
      }
      if (item.gap) {
        missing.rows++;
        if (missing.first.length < 3) missing.first.push(row);
        if (item.gap === 'separate') missing.separate++;
        else missing.capacity += item.v.input;
        if (item.gap === 'unspecified') missing.unspecified++;
      }
      for (const k of keys) counts[k] += item.v[k];
      requests++;
    }
    const out = { counts, model, requests, missingIds, duplicates, rows: records.length };
    // Withhold the unsplit pool from both billable buckets until a reading is supplied.
    if (missing.rows) {
      counts.input -= missing.capacity;
      out.missing = missing;
    }
    if (records[0].basis) {
      out.tableBasis = records[0].basis;
      out.checkedTotals = records[0].hasTotal;
    }
    return out;
  }

  // Rates are decimal USD per million tokens, scaled by 10^9.
  // Products thus denote 10^-15 USD. Round only in presentation code.
  function parseRate(value, field) {
    const s = String(value ?? '').trim();
    if (!/^\d{1,7}(?:\.\d{1,9})?$/.test(s)) throw new Validation(s ? 'rate' : 'unpriced', 0, field);
    const [whole, frac = ''] = s.split('.');
    return BigInt(whole) * 1000000000n + BigInt(frac.padEnd(9, '0'));
  }
  function amount(n) {
    const sign = n < 0n ? '-' : '';
    if (n < 0n) n = -n;
    const s = String(n).padStart(16, '0');
    const digits = s.slice(-15).replace(/0+$/, '');
    return sign + s.slice(0, -15) + (digits ? '.' + digits : '');
  }
  function quote(result, rates, repeat = 1) {
    if (result.missing) throw new Validation('missingReads', result.missing.first[0]);
    if (!object(rates)) throw new Validation('rates');
    if (!Number.isSafeInteger(repeat) || repeat < 1 || repeat > 1000000) throw new Validation('repeat');
    let total = 0n;
    const items = [];
    for (const k of keys) {
      const tokens = result.counts[k] * BigInt(repeat);
      if (tokens === 0n) continue;
      const price = parseRate(rates[k], k);
      const units = price * tokens;
      total += units;
      items.push({
        kind: k,
        tokens: tokens.toString(),
        usdPerMillion: amount(price * 1000000n),
        usd: amount(units),
      });
    }
    return { repeat, usd: amount(total), items };
  }
  function units(q) {
    return q.items.reduce((s, i) => s + BigInt(i.tokens) * parseRate(i.usdPerMillion), 0n);
  }
  function compare(result, a, b, repeat = 1) {
    const A = quote(result, a, repeat),
      B = quote(result, b, repeat);
    return {
      format: 'usage-receipt/1',
      rows: result.rows,
      requests: result.requests,
      duplicates: result.duplicates,
      missingIds: result.missingIds,
      A,
      B,
      differenceBminusA: amount(units(B) - units(A)),
      ...(result.cacheAssumption ? { cacheAssumption: result.cacheAssumption } : {}),
    };
  }
  function readLimits(result, inclusive = false) {
    const m = result.missing;
    if (!m) return null;
    const minimum = result.counts.read;
    const basis = m.separate ? 'separate' : m.unspecified ? 'unspecified' : 'inclusive';
    const bounded = !m.separate && (!m.unspecified || inclusive === true);
    return { minimum, maximum: bounded ? minimum + m.capacity : null, basis };
  }
  function setReadTotal(result, value, inclusive = false) {
    const m = result.missing;
    const lim = readLimits(result, inclusive);
    if (!m || typeof value !== 'string' || !/^(0|[1-9][0-9]{0,20})$/.test(value))
      throw new Validation('readTotal');
    const total = BigInt(value);
    if (total < lim.minimum || (lim.maximum !== null && total > lim.maximum))
      throw new Validation('readTotal');
    const extra = total - lim.minimum;
    // Outside an inclusive basis the input does not cap cache reads. Do not infer
    // an allocation across different bases. Zero extra reads is safe on either.
    if (extra && lim.maximum === null) throw new Validation('readBasis', m.first[0]);
    const { missing, ...rest } = result;
    return {
      ...rest,
      counts: { ...result.counts, input: result.counts.input + missing.capacity - extra, read: total },
      cacheAssumption: {
        missingRows: missing.rows,
        reportedPerBatch: String(lim.minimum),
        totalPerBatch: value,
        basis: lim.basis,
        assumedInclusive: lim.basis === 'unspecified' && inclusive === true,
      },
    };
  }

  // Delta is affine on integer read counts. Price A and B at the SAME count:
  // the cheapest A and most expensive B can be mutually exclusive.
  function readWindow(result, a, b, repeat = 1, inclusive = false) {
    const lim = readLimits(result, inclusive);
    if (!lim || lim.maximum === null) throw new Validation('readBasis', result.missing?.first[0]);
    const { minimum, maximum } = lim;
    const at = (x) => compare(setReadTotal(result, String(x), inclusive), a, b, repeat);
    const low = at(minimum),
      high = at(maximum);
    const difference = (r) => units(r.B) - units(r.A);
    const left = difference(low),
      right = difference(high);
    const bands = [];
    const outcome = (d) => (d === 0n ? 'equal' : d > 0n ? 'A' : 'B');
    function band(start, end, cheaper) {
      if (start <= end) bands.push({ from: String(start), through: String(end), cheaper });
    }
    if (outcome(left) === outcome(right)) band(minimum, maximum, outcome(left));
    else {
      const abs = (n) => (n < 0n ? -n : n);
      const step = abs(right - left) / (maximum - minimum);
      const distance = abs(left);
      const boundary = minimum + distance / step;
      const tie = distance % step === 0n;
      band(minimum, boundary - (tie ? 1n : 0n), outcome(left));
      if (tie) band(boundary, boundary, 'equal');
      band(boundary + 1n, maximum, outcome(right));
    }
    return {
      format: 'usage-cache-window/1',
      repeat,
      low,
      high,
      bands,
      differenceBminusA: {
        minimum: amount(left < right ? left : right),
        maximum: amount(left > right ? left : right),
      },
    };
  }
  // A is fixed. In B, every lost cache read is billed once as fresh input.
  // The difference is affine in retained tokens. Solve both signs of the
  // slope, including exact equality, without rounding a price or a token.
  function retention(result, a, b, repeat, percent) {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new Validation('retain');
    const A = quote(result, a, repeat);
    const B = quote(result, b, repeat);
    const all = result.counts.read * BigInt(A.repeat);
    if (all === 0n) return null;
    const fresh = parseRate(b.input, 'input');
    const spread = fresh - parseRate(b.read, 'read');
    const fullB = units(B);
    const fullDelta = fullB - units(A);
    const coldDelta = fullDelta + all * spread;
    const retained = (all * BigInt(percent)) / 100n;
    const lost = all - retained;
    let affordable = null;
    if (coldDelta <= 0n || fullDelta <= 0n) {
      const min = coldDelta > 0n ? (coldDelta + spread - 1n) / spread : 0n;
      const max = fullDelta > 0n ? -coldDelta / -spread : all;
      affordable = {
        minTokens: String(min),
        maxTokens: String(max),
        // For a slider step p, retained = floor(all * p / 100).
        minPercentStep: Number((100n * min + all - 1n) / all),
        maxPercentStep: max === all ? 100 : Number((100n * (max + 1n) - 1n) / all),
      };
    }
    return {
      format: 'usage-retention/1',
      percent,
      originalReadTokens: String(all),
      retainedReadTokens: String(retained),
      shiftedToInput: String(lost),
      bInputUsdPerMillion: amount(fresh * 1000000n),
      aUsd: A.usd,
      bUsd: amount(fullB + lost * spread),
      differenceBminusA: amount(fullDelta + lost * spread),
      bNoMoreThanA: affordable,
    };
  }
  return Object.freeze({
    keys,
    audit,
    readLimits,
    setReadTotal,
    readWindow,
    quote,
    compare,
    retention,
    parseRate,
    Validation,
    maxSize,
    maxRows,
  });
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Receipt;
