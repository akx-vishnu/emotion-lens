import {
  EMOTIONS,
  MAX_TEXT,
  MAX_ROWS,
  analyzeText,
  topEmotion,
  ranked,
  confidenceNote,
  summaryText,
} from './analysis.js';
import { parseCSV, toCSV, guessTextColumn } from './csv.js';
import './style.css';

const $ = (id) => document.getElementById(id);
const percent = (score) => `${(score * 100).toFixed(1)}%`;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/* ---------- model worker ---------- */
let worker;
let nextId = 0;
const pending = new Map();

function startWorker() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') {
      $('loading').hidden = false;
      $('progress').value = data.loaded / data.total;
      $('progress-label').textContent =
        `Downloading model: ${Math.round(data.loaded / 1e6)} of ${Math.round(data.total / 1e6)} MB (first visit only)`;
      return;
    }
    if (data.type === 'ready') {
      $('loading').hidden = true;
      $('model-pill').textContent = '✅ Model ready';
      return;
    }
    const request = pending.get(data.id);
    pending.delete(data.id);
    if (data.type === 'result') request?.resolve(data.results);
    else request?.reject(new Error(`Could not run the model: ${data.message}`));
  };
  worker.onerror = () => {
    pending.forEach(({ reject }) => reject(new Error('The model failed to start. Reload and try again.')));
    pending.clear();
    worker.terminate();
    worker = undefined;
  };
}

function classify(texts) {
  if (!worker) {
    startWorker();
    $('progress').removeAttribute('value');
    $('progress-label').textContent = 'Loading the model…';
    $('loading').hidden = false;
  }
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    worker.postMessage({ id, texts });
  });
}

let busy = false;
async function run(task) {
  if (busy) return;
  busy = true;
  $('error').hidden = true;
  document.querySelectorAll('[data-lock]').forEach((node) => (node.disabled = true));
  try {
    await task();
  } catch (error) {
    $('error').textContent = error.message;
    $('error').hidden = false;
  } finally {
    busy = false;
    $('loading').hidden = true;
    document.querySelectorAll('[data-lock]').forEach((node) => (node.disabled = false));
  }
}

/* ---------- single text ---------- */
const EXAMPLES = [
  'I finally got the job! I can’t stop smiling.',
  'This is the third time my order arrived broken. Unacceptable.',
  'I keep hearing noises downstairs and I’m home alone.',
  'The meeting is at 3 pm on Tuesday.',
  'The food looked great. Then I found a hair in it. I never expected that from this place.',
];

function badge(label) {
  return `${EMOTIONS[label].emoji} ${label}`;
}

function bar(label, score) {
  const fill = el('span', { className: 'fill' });
  fill.style.width = percent(score);
  fill.style.background = EMOTIONS[label].color;
  return el(
    'li',
    {},
    el('span', { className: 'name' }, badge(label)),
    el('span', { className: 'track' }, fill),
    el('span', { className: 'score' }, percent(score)),
  );
}

function mixSegments(entries) {
  return entries.map(([label, share]) => {
    const segment = el('span', { title: `${label} ${percent(share)}` });
    segment.style.flexGrow = share;
    segment.style.background = EMOTIONS[label].color;
    return segment;
  });
}

let latest;

function showResult(result) {
  const { scores, top, sentences } = result;
  latest = result;
  $('mood').style.setProperty('--mood', EMOTIONS[top].color);
  $('mood-emoji').textContent = EMOTIONS[top].emoji;
  $('headline').textContent = `${top} · ${percent(scores[top])}`;
  $('mood-note').textContent = confidenceNote(scores);
  $('mix').replaceChildren(...mixSegments(ranked(scores)));
  $('bars').replaceChildren(...ranked(scores).map(([label, score]) => bar(label, score)));
  $('breakdown').hidden = sentences.length === 0;
  $('sentences').replaceChildren(
    ...sentences.map((s) => {
      const item = el('li', {}, el('p', {}, s.text), el('span', {}, `${badge(s.top)} ${percent(s.scores[s.top])}`));
      item.style.borderColor = EMOTIONS[s.top].color;
      item.style.background = `color-mix(in srgb, ${EMOTIONS[s.top].color} 10%, transparent)`;
      return item;
    }),
  );
  $('copied').textContent = '';
  $('empty').hidden = true;
  $('result').hidden = false;
  if (matchMedia('(max-width: 820px)').matches) $('result').scrollIntoView({ block: 'nearest' });
}

function download(name, type, ...parts) {
  const url = URL.createObjectURL(new Blob(parts, { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function clearResult() {
  $('result').hidden = true;
  $('empty').hidden = false;
}

$('clear').addEventListener('click', () => {
  input.value = '';
  count();
  clearResult();
  $('error').hidden = true;
  input.focus();
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(summaryText(latest));
    $('copied').textContent = 'Copied';
  } catch {
    $('copied').textContent = 'Copy was blocked by the browser';
  }
});

$('save-json').addEventListener('click', () =>
  download('emotion-result.json', 'application/json', JSON.stringify(latest, null, 2)),
);

/* ---------- theme ---------- */
const THEMES = ['system', 'light', 'dark'];
function setTheme(theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  $('theme').textContent = { system: '🖥️ Auto', light: '☀️ Light', dark: '🌙 Dark' }[theme];
  $('theme').dataset.value = theme;
  $('theme').setAttribute('aria-label', `Theme: ${theme}. Click to change.`);
}
let saved = 'system';
try {
  saved = localStorage.getItem('theme') ?? 'system';
} catch {}
setTheme(THEMES.includes(saved) ? saved : 'system');
$('theme').addEventListener('click', () => {
  const next = THEMES[(THEMES.indexOf($('theme').dataset.value) + 1) % THEMES.length];
  setTheme(next);
  try {
    localStorage.setItem('theme', next);
  } catch {}
});

const input = $('input');
input.maxLength = MAX_TEXT;
const count = () => ($('count').textContent = `${input.value.length} / ${MAX_TEXT}`);
count();
input.addEventListener('input', count);

const analyze = () =>
  run(async () => {
    clearResult();
    $('analyze').textContent = 'Analyzing…';
    try {
      showResult(await analyzeText(input.value, classify));
    } finally {
      $('analyze').textContent = 'Analyze';
    }
  });

$('analyze').addEventListener('click', analyze);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) analyze();
});
$('examples').append(
  ...EXAMPLES.map((text, i) => {
    const names = ['🎉 Good news', '📦 Complaint', '🌙 Night noises', '🗓️ Just facts', '🍽️ Mixed review'];
    const button = el('button', { type: 'button', className: 'chip', title: text }, names[i]);
    button.dataset.lock = '';
    button.addEventListener('click', () => {
      input.value = text;
      count();
      analyze();
    });
    return button;
  }),
);

/* ---------- tabs ---------- */
const tabs = [...document.querySelectorAll('[role=tab]')];
function selectTab(tab) {
  for (const other of tabs) {
    other.setAttribute('aria-selected', String(other === tab));
    other.tabIndex = other === tab ? 0 : -1;
    $(other.getAttribute('aria-controls')).hidden = other !== tab;
  }
  $('error').hidden = true;
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    selectTab(next);
    next.focus();
  });
});

/* ---------- CSV batch ---------- */
let header = [];
let rows = [];
let output = [];
let cancelled = false;

const SAMPLE = `id,review
1,"Absolutely love it, works better than I expected!"
2,"The package arrived two weeks late and the box was crushed."
3,"It smells awful, like something rotted inside."
4,"I'm worried the battery might overheat at night."
5,"It is a standard phone charger."
6,"Wow, I did not expect a free gift in the box!"
7,"So disappointed. My old one was much better."`;

function loadCSV(getText, size = 0) {
  return run(async () => {
    $('batch-setup').hidden = true;
    $('batch-result').hidden = true;
    if (size > 2e6) throw new Error('Choose a CSV smaller than 2 MB.');
    [header, ...rows] = parseCSV(await getText());
    if (!header || rows.length === 0) throw new Error('The CSV needs a header row and at least one data row.');

    $('column').replaceChildren(...header.map((name, i) => el('option', { value: i }, name || `Column ${i + 1}`)));
    $('column').value = guessTextColumn(header, rows);
    $('file-info').textContent =
      rows.length > MAX_ROWS
        ? `${rows.length} rows found. Only the first ${MAX_ROWS} will be analyzed.`
        : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'} found.`;
    $('batch-setup').hidden = false;
  });
}

const openFile = (file) => file && loadCSV(() => file.text(), file.size);
$('file').addEventListener('change', () => {
  openFile($('file').files[0]);
  $('file').value = ''; // lets the same file be picked again
});
$('sample').addEventListener('click', () => loadCSV(async () => SAMPLE));

// Stop the browser from opening a file that misses the drop zone.
for (const type of ['dragover', 'drop']) window.addEventListener(type, (event) => event.preventDefault());
$('drop').addEventListener('dragover', () => $('drop').classList.add('over'));
$('drop').addEventListener('dragleave', () => $('drop').classList.remove('over'));
$('drop').addEventListener('drop', (event) => {
  $('drop').classList.remove('over');
  openFile(event.dataTransfer.files[0]);
});

function applyFilter() {
  const wanted = $('filter').value;
  for (const row of $('table-body').rows) row.hidden = wanted !== '' && row.dataset.top !== wanted;
}
$('filter').replaceChildren(
  el('option', { value: '' }, 'All emotions'),
  ...Object.keys(EMOTIONS).map((label) => el('option', { value: label }, badge(label))),
);
$('filter').addEventListener('change', applyFilter);

$('cancel').addEventListener('click', () => (cancelled = true));

$('run-batch').addEventListener('click', () =>
  run(async () => {
    const column = Number($('column').value);
    const selected = rows.slice(0, MAX_ROWS);
    const labels = Object.keys(EMOTIONS);
    const totals = {};
    cancelled = false;
    output = [[...header, 'top_emotion', ...labels]];
    $('table-body').replaceChildren();
    $('summary-mix').replaceChildren();
    $('filter').value = '';
    $('batch-progress').value = 0;
    $('batch-progress').hidden = false;
    $('batch-result').hidden = false;
    $('cancel').hidden = false;
    $('download').hidden = true;

    try {
      for (const [index, row] of selected.entries()) {
        if (cancelled) break;
        const text = (row[column] ?? '').trim();
        $('batch-status').textContent = `Analyzing row ${index + 1} of ${selected.length}…`;
        let result;
        try {
          result = await analyzeText(text, classify);
        } catch (error) {
          if (!error.message.startsWith('Please enter')) throw error;
        }
        const cells = header.map((_, i) => row[i] ?? '');
        output.push([...cells, result?.top ?? '', ...labels.map((l) => result?.scores[l].toFixed(4) ?? '')]);
        if (result) totals[result.top] = (totals[result.top] ?? 0) + 1;
        $('batch-progress').value = (index + 1) / selected.length;
        const line = el(
            'tr',
            {},
            el('td', {}, String(index + 1)),
            el('td', {}, text),
            el('td', {}, result ? badge(result.top) : 'skipped (empty)'),
            el('td', {}, result ? percent(result.scores[result.top]) : ''),
        );
        line.dataset.top = result?.top ?? '';
        $('table-body').append(line);
        applyFilter();
      }
    } finally {
      const done = output.length - 1;
      $('cancel').hidden = true;
      $('batch-progress').hidden = true;
      $('download').hidden = done === 0;
      $('batch-status').textContent = `${done} of ${selected.length} rows analyzed.`;
      const analyzed = Object.values(totals).reduce((a, b) => a + b, 0);
      if (analyzed) {
        const main = topEmotion(totals);
        $('batch-status').textContent += ` Most common: ${badge(main)}.`;
        $('summary-mix').replaceChildren(...mixSegments(ranked(totals).map(([label, n]) => [label, n / analyzed])));
      }
    }
  }),
);

$('download').addEventListener('click', () =>
  download('emotions.csv', 'text/csv;charset=utf-8', '\uFEFF', toCSV(output)),
);
