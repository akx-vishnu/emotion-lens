import { EMOTIONS, MAX_TEXT, MAX_ROWS, analyzeText, topEmotion } from './analysis.js';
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
  if (!worker) startWorker();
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

function showResult({ scores, top, sentences }) {
  $('headline').textContent = `${badge(top)} · ${percent(scores[top])}`;
  $('headline').style.borderColor = EMOTIONS[top].color;
  $('bars').replaceChildren(
    ...Object.entries(scores)
      .sort((a, b) => b[1] - a[1])
      .map(([label, score]) => bar(label, score)),
  );
  $('breakdown').hidden = sentences.length === 0;
  $('sentences').replaceChildren(
    ...sentences.map((s) => {
      const item = el('li', {}, el('p', {}, s.text), el('span', {}, `${badge(s.top)} ${percent(s.scores[s.top])}`));
      item.style.borderColor = EMOTIONS[s.top].color;
      return item;
    }),
  );
  $('result').hidden = false;
}

const input = $('input');
input.maxLength = MAX_TEXT;
const count = () => ($('count').textContent = `${input.value.length} / ${MAX_TEXT}`);
count();
input.addEventListener('input', count);

const analyze = () =>
  run(async () => {
    $('result').hidden = true;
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
    const button = el('button', { type: 'button', className: 'chip', title: text }, `Example ${i + 1}`);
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
for (const tab of document.querySelectorAll('[role=tab]')) {
  tab.addEventListener('click', () => {
    for (const other of document.querySelectorAll('[role=tab]')) {
      other.setAttribute('aria-selected', String(other === tab));
      $(other.getAttribute('aria-controls')).hidden = other !== tab;
    }
    $('error').hidden = true;
  });
}

/* ---------- CSV batch ---------- */
let header = [];
let rows = [];
let output = [];
let cancelled = false;

$('file').addEventListener('change', () =>
  run(async () => {
    const file = $('file').files[0];
    $('batch-setup').hidden = true;
    $('batch-result').hidden = true;
    if (!file) return;
    if (file.size > 2e6) throw new Error('Choose a CSV smaller than 2 MB.');
    [header, ...rows] = parseCSV(await file.text());
    if (!header || rows.length === 0) throw new Error('The CSV needs a header row and at least one data row.');

    $('column').replaceChildren(...header.map((name, i) => el('option', { value: i }, name || `Column ${i + 1}`)));
    $('column').value = guessTextColumn(header, rows);
    $('file-info').textContent =
      rows.length > MAX_ROWS
        ? `${rows.length} rows found. Only the first ${MAX_ROWS} will be analyzed.`
        : `${rows.length} rows found.`;
    $('batch-setup').hidden = false;
  }),
);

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
    $('summary').replaceChildren();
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
        $('table-body').append(
          el(
            'tr',
            {},
            el('td', {}, String(index + 1)),
            el('td', {}, text),
            el('td', {}, result ? badge(result.top) : 'skipped (empty)'),
            el('td', {}, result ? percent(result.scores[result.top]) : ''),
          ),
        );
      }
    } finally {
      const done = output.length - 1;
      $('cancel').hidden = true;
      $('download').hidden = done === 0;
      $('batch-status').textContent = `${done} of ${selected.length} rows analyzed.`;
      const analyzed = Object.values(totals).reduce((a, b) => a + b, 0);
      if (analyzed) {
        const main = topEmotion(totals);
        $('batch-status').textContent += ` Most common: ${badge(main)}.`;
        $('summary').replaceChildren(
          ...Object.entries(totals)
            .sort((a, b) => b[1] - a[1])
            .map(([label, n]) => bar(label, n / analyzed)),
        );
      }
    }
  }),
);

$('download').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob(['﻿', toCSV(output)], { type: 'text/csv;charset=utf-8' }));
  el('a', { href: url, download: 'emotions.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
