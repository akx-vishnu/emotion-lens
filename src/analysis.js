// Pure logic, no DOM and no model, so it can be tested with a fake classifier.

export const EMOTIONS = {
  joy: { emoji: '😄', color: '#e0a100' },
  surprise: { emoji: '😲', color: '#c2559d' },
  neutral: { emoji: '😐', color: '#7b8494' },
  sadness: { emoji: '😢', color: '#3b76d6' },
  fear: { emoji: '😨', color: '#8257c9' },
  anger: { emoji: '😠', color: '#d64545' },
  disgust: { emoji: '🤢', color: '#4c9a4a' },
};

export const MAX_TEXT = 5000;
export const MAX_ROWS = 500;
const MAX_CHUNK = 1000; // keeps each piece well under the model's 512-token limit

function chunk(sentence) {
  if (sentence.length <= MAX_CHUNK) return [sentence];
  const parts = [];
  let rest = sentence;
  while (rest.length > MAX_CHUNK) {
    const space = rest.lastIndexOf(' ', MAX_CHUNK);
    const cut = space > 0 ? space : MAX_CHUNK;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

export function splitSentences(text) {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
  return text
    .split(/\n+/)
    .flatMap((line) => Array.from(segmenter.segment(line), (s) => s.segment.trim()))
    .filter((s) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(s))
    .flatMap(chunk);
}

export function topEmotion(scores) {
  return Object.keys(scores).reduce((best, label) => (scores[label] > scores[best] ? label : best));
}

export function weightedAverage(items) {
  const total = items.reduce((sum, item) => sum + item.text.length, 0);
  const average = {};
  for (const { text, scores } of items) {
    for (const [label, score] of Object.entries(scores)) {
      average[label] = (average[label] ?? 0) + (score * text.length) / total;
    }
  }
  return average;
}

export function ranked(scores) {
  return Object.entries(scores).sort((a, b) => b[1] - a[1]);
}

/** Plain-language read of how clear the leading emotion is. */
export function confidenceNote(scores) {
  const [[, first], [second, runnerUp]] = ranked(scores);
  if (first - runnerUp < 0.15) return `Mixed: ${second} is close behind.`;
  return first >= 0.75 ? 'A clear signal.' : `Leaning, with some ${second}.`;
}

export function summaryText({ scores, top }) {
  const lines = ranked(scores).map(([label, score]) => `${label}: ${(score * 100).toFixed(1)}%`);
  return [`Main emotion: ${top}`, ...lines].join('\n');
}

/**
 * classify(texts) resolves to one {label: score} object per text.
 * Short text is scored whole; longer text is the length-weighted average of its sentences.
 */
export async function analyzeText(input, classify) {
  const text = input.trim();
  const sentences = splitSentences(text);
  if (sentences.length === 0) throw new Error('Please enter some text to analyze.');

  const wholeFits = text.length <= MAX_CHUNK;
  const scored = await classify(sentences.length > 1 && wholeFits ? [text, ...sentences] : sentences);
  const offset = scored.length - sentences.length;
  const breakdown = sentences.map((sentence, i) => {
    const scores = scored[i + offset];
    return { text: sentence, scores, top: topEmotion(scores) };
  });
  const scores = wholeFits ? scored[0] : weightedAverage(breakdown);

  return { scores, top: topEmotion(scores), sentences: breakdown.length > 1 ? breakdown : [] };
}
