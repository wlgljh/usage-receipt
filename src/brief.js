// An independent worked example, reachable from the main screen and a shareable link.
Object.assign(labels, {
  briefOpen: ['格式不匹配？试个样例', 'Different format? Try an example'],
  briefBack: ['← 返回复算', '← Calculator'],
  briefLocal: ['只用虚构数据', 'Fictional data only'],
  briefTitle: ['三行记录该算多少？', 'How many tokens count?'],
  briefIntro: [
    '用三行虚构数据，看看缓存和重复记录如何影响总量。这里不读取你的账单或单价。',
    'Choose the rules that fit your bill and check three example rows. This page uses fixed samples only. Your records and prices stay in the calculator.',
  ],
  pickHead: ['选择计数规则', 'Choose the rules'],
  types: ['原始文件', 'Source file'],
  basisHead: ['输入量 up 包含缓存读取吗？', 'Does up include cache reads?'],
  inRead: ['已含缓存', 'Included in up'],
  outRead: ['缓存另计', 'Billed separately'],
  idHead: ['前两行数字相同，怎么算？', 'How do you count the first two rows?'],
  oneRef: ['同号只算一次', 'Same ID, count once'],
  eachRef: ['无编号，分别算', 'No IDs, count both'],
  bSave: ['下载原样例 ↓', 'Save source ↓'],
  bResultHead: ['核对总用量', 'Check the expected result'],
  bInputName: ['普通输入', 'Fresh input'],
  bReadName: ['缓存读取', 'Cache reads'],
  bOutputName: ['输出', 'Output'],
  bCsvSave: ['下载转换后的 CSV ↓', 'Save the converted CSV ↓'],
  bVerify: ['新标签页复算这三行 ↗', 'Check these rows in a new tab ↗'],
  replayLabel: ['示例 · 转换结果', 'Sample · Converted CSV'],
  briefOfferHead: ['生成一份适配需求', 'Get the example brief'],
  bOffer: [
    '草稿含原始三行、转换结果和验收值。换选项时，草稿也会跟着变。可以留给自己核对，或交给开发者。',
    'The brief includes both files and the expected counts. It updates with your choices. Keep it as a test case or share it with a developer.',
  ],
  bCopy: ['复制虚构样例和需求', 'Copy example brief'],
  bFile: ['保存为文本 ↓', 'Save text ↓'],
  bAsk: ['需要定制解析器？', 'Need a custom parser?'],
  bFee: [
    '适配一种简单格式，39 元起。交付本地解析器和回归测试，开发时会使用 AI。价格和交期另议，询价不构成订单。',
    'Small adapters for one format start at CNY 39, including a local parser and a regression test. AI-assisted. Agree on price and timing before ordering.',
  ],
  bLink: ['去 GitHub 询价 ↗', 'Request an estimate on GitHub ↗'],
  bSafety: [
    '表单公开，打开时不会带入内容。请自行粘贴草稿，按需改写虚构字段。不要附真实日志、密钥、联系方式或付款信息。',
    'Public form. Nothing is prefilled. Paste the draft and edit only invented fields. Omit logs, keys, contact details and payment information.',
  ],
  bPeek: ['查看完整草稿', 'Preview the full brief'],
  bText: ['虚构样例和需求全文', 'Complete fictional example and requirements'],
  bCopyOK: ['已复制当前草稿，可粘贴到公开表单。', 'Current brief copied. You can paste it into the public form.'],
  bCopyManual: ['已选中草稿，请手动复制或保存文本。', 'Brief selected. Copy manually or save the text file.'],
  bCopyOld: ['选项已变，剪贴板可能还是旧稿，请重新复制。', 'Options changed. Copy again to update your clipboard.'],
  bSaved: ['已请求保存当前草稿。', 'Text download requested.'],
});
// Only a new document can load a replay. There are eight fixed examples and no free-text parameters.
let worked, copied = false, copyVersion = 0;
const replaySample = 6;
const replayChoice = replay && AdapterFixture.make(
  replay[2] === 'jsonl', replay[3] === 'total', replay[4] === 'id', en, Receipt.audit,
);
if (replayChoice) {
  const opt = node('option');
  opt.value = String(replaySample);
  opt.dataset.t = 'replayLabel';
  by('samples').append(opt);
  demo.examples[replaySample] = replayChoice.standard;
  by(replay[2] === 'jsonl' ? 'bJson' : 'bCsv').checked = true;
  by(replayChoice.included ? 'bTotal' : 'bFresh').checked = true;
  by(replayChoice.dedup ? 'bDedup' : 'bEach').checked = true;
}
const calculatorAnchor = /^#(?:zh|en)\/(csv|missing)$/.exec(location.hash)?.[1] || '';
const briefRoute = /^#(zh|en)\/brief$/;
function renderExample() {
  const sample = AdapterFixture.make(
    by('bJson').checked, by('bTotal').checked, by('bDedup').checked, en, Receipt.audit,
  );
  const changed = worked && sample.draft !== worked.draft;
  if (changed) {
    copyVersion++;
    show(by('bFeedback'), copied ? t('bCopyOld') : '');
  }
  worked = sample;
  by('bFileName').textContent = 'sample.' + sample.format.toLowerCase();
  by('bMap').textContent = (sample.prefix ? say('取 units 里的三个计数。', 'Use the counters in units. ') : '') + sample.mapping;
  by('bRaw').textContent = sample.original.trimEnd();
  by('bGrand').textContent = group(sample.total);
  by('bJump').textContent = group(sample.total) + say(' Tokens · 查看明细 ↓', ' tokens · See breakdown ↓');
  by('bApplied').textContent = sample.dedup
    ? say('3 行 → 2 次请求。编号 A 重复，只计一次。', '3 rows → 2 requests. The two A rows count once.')
    : say('3 行 → 3 次请求。数字相同也分别计费。', '3 rows → 3 requests. Identical counts are billed separately.');
  for (const [key, value] of [['Input', sample.input], ['Read', sample.read], ['Output', sample.output]]) {
    by('b' + key + 'Count').textContent = group(value);
    by('meter' + key).style.width = Number(value) * 100 / Number(sample.total) + '%';
  }
  by('bWhy').textContent = sample.included
    ? say('普通输入为 ', 'Fresh input = ') + group(sample.rawInput) + ' − ' + group(sample.read) +
      ' = ' + group(sample.input) + say('。缓存只计一次。', '. Cache reads count once.')
    : say('普通输入保持 ', 'Fresh input stays at ') + group(sample.input) +
      say('，另加缓存读取 ', '. Add ') + group(sample.read) + say('。', ' cache reads.');
  by('bVerify').href = (en ? '#en/' : '#zh/') + 'verify/' + sample.format.toLowerCase() +
    (sample.included ? '/total' : '/fresh') + (sample.dedup ? '/id' : '/rows');
  by('bReplay').textContent = say(
    '用虚构单价算一批，不影响当前账单。', 'One batch, fictional rates. Your current data stays here.',
  ) + (sample.dedup ? '' : say('这三行按独立请求计算。', ' All three rows count separately.'));
  by('bAnnounce').textContent = sample.format + ' · ' + sample.expected;
  if (by('bDraft').value !== sample.draft) {
    by('bDraft').value = sample.draft;
    by('bDraft').scrollTop = 0;
    by('bDraft').setSelectionRange(0, 0);
  }
}
function locateBrief(focus = false) {
  const open = briefRoute.test(location.hash);
  const switching = open === by('brief').hidden;
  const lang = en ? '#en' : '#zh';
  by('openBrief').href = lang + '/brief';
  by('briefBack').href = lang + (calculatorAnchor ? '/' + calculatorAnchor : '');
  by('methodLink').hidden = open;
  by('brief').hidden = !open;
  by('calculator').hidden = open;
  by('skip').textContent = open ? say('进入格式样例', 'Skip to example') : t('skip');
  document.title = 'Usage Receipt · ' + t(open ? 'briefTitle' : 'title');
  if (open) renderExample();
  if (switching && focus) {
    if (open) {
      by('briefTitle').focus({ preventScroll: true });
      document.scrollingElement?.scrollTo?.(0, 0);
    } else {
      by('openBrief').focus();
    }
  }
}
by('bJump').addEventListener('click', () => {
  by('bResultHead').focus({ preventScroll: true });
  by('bResultHead').scrollIntoView?.({ block: 'start' });
});
by('skip').addEventListener('click', (event) => {
  if (by('brief').hidden) return;
  event.preventDefault();
  by('briefTitle').focus();
});
window.addEventListener('hashchange', () => {
  // Fragment navigation switches panels only. Never replace calculator inputs via the URL.
  locateBrief(true);
});
for (const option of document.querySelectorAll('#brief input[type="radio"]')) {
  option.addEventListener('change', renderExample);
}
by('copyBrief').addEventListener('click', async () => {
  if (!worked || by('brief').hidden) return;
  const serial = ++copyVersion;
  const frozen = worked;
  copied = true;
  try {
    await navigator.clipboard.writeText(frozen.draft);
    if (serial !== copyVersion) return;
    show(by('bFeedback'), t('bCopyOK'));
  } catch {
    if (serial !== copyVersion || by('brief').hidden) return;
    by('bDraft').value = frozen.draft;
    by('briefPreview').open = true;
    by('bDraft').focus();
    by('bDraft').select();
    show(by('bFeedback'), t('bCopyManual'));
  }
});
by('getOriginal').addEventListener('click', () => {
  if (worked.format === 'CSV') saveFile(worked.original, 'text/csv;charset=utf-8', 'sample.csv');
  else saveFile(worked.original, 'application/x-ndjson;charset=utf-8', 'sample.jsonl');
});
by('getStandard').addEventListener('click', () => {
  saveFile(worked.standard, 'text/csv;charset=utf-8', 'converted.csv');
});
by('getBrief').addEventListener('click', () => {
  copyVersion++;
  saveFile(worked.draft + '\n', 'text/plain;charset=utf-8', 'adapter-brief.txt');
  show(by('bFeedback'), t('bSaved'));
});
