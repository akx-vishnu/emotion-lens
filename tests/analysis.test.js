import { describe, it, expect, vi } from 'vitest';
import { analyzeText, splitSentences, weightedAverage, topEmotion, confidenceNote, summaryText } from '../src/analysis.js';
import { parseCSV, toCSV, guessTextColumn } from '../src/csv.js';

// Stands in for the model: "happy" scores as joy, everything else as sadness.
const fake = vi.fn(async (texts) =>
  texts.map((t) => (t.includes('happy') ? { joy: 0.9, sadness: 0.1 } : { joy: 0.2, sadness: 0.8 })),
);

describe('analyzeText', () => {
  it('rejects blank input without calling the model', async () => {
    fake.mockClear();
    await expect(analyzeText('  \n ... ', fake)).rejects.toThrow('Please enter');
    expect(fake).not.toHaveBeenCalled();
  });

  it('returns no breakdown for one sentence', async () => {
    const result = await analyzeText('I am happy.', fake);
    expect(result.top).toBe('joy');
    expect(result.sentences).toEqual([]);
  });

  it('breaks short multi-sentence text down and scores the whole', async () => {
    const result = await analyzeText('I am happy. It rained.', fake);
    expect(result.top).toBe('joy'); // the whole text contains "happy"
    expect(result.sentences.map((s) => s.top)).toEqual(['joy', 'sadness']);
  });

  it('averages sentence scores for long text', async () => {
    const result = await analyzeText('It rained all day. '.repeat(100), fake);
    expect(result.top).toBe('sadness');
    expect(result.scores.sadness).toBeCloseTo(0.8);
  });
});

describe('helpers', () => {
  it('splits on sentences and newlines', () => {
    expect(splitSentences('One. Two!\nThree')).toEqual(['One.', 'Two!', 'Three']);
  });

  it('chunks a very long sentence', () => {
    const parts = splitSentences('word '.repeat(600));
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 1000)).toBe(true);
  });

  it('weights the average by length and picks the top', () => {
    const average = weightedAverage([
      { text: 'aaa', scores: { joy: 1, fear: 0 } },
      { text: 'a', scores: { joy: 0, fear: 1 } },
    ]);
    expect(average).toEqual({ joy: 0.75, fear: 0.25 });
    expect(topEmotion(average)).toBe('joy');
  });
});

describe('result wording', () => {
  it('describes how clear the top emotion is', () => {
    expect(confidenceNote({ joy: 0.5, fear: 0.45 })).toBe('Mixed: fear is close behind.');
    expect(confidenceNote({ joy: 0.9, fear: 0.1 })).toBe('A clear signal.');
    expect(confidenceNote({ joy: 0.6, fear: 0.2 })).toBe('Leaning, with some fear.');
  });

  it('builds a copyable summary, highest first', () => {
    expect(summaryText({ top: 'joy', scores: { fear: 0.1, joy: 0.9 } })).toBe(
      'Main emotion: joy\njoy: 90.0%\nfear: 10.0%',
    );
  });
});

describe('csv', () => {
  it('parses quotes, commas, newlines and a BOM', () => {
    expect(parseCSV('﻿id,text\r\n1,"a, ""b""\nc"\r\n\r\n')).toEqual([
      ['id', 'text'],
      ['1', 'a, "b"\nc'],
    ]);
  });

  it('rejects an unclosed quote', () => {
    expect(() => parseCSV('a\n"oops')).toThrow('unclosed');
  });

  it('escapes cells and neutralises formulas', () => {
    expect(toCSV([['=1+1', 'a,b', 'say "hi"']])).toBe('\'=1+1,"a,b","say ""hi"""');
  });

  it('guesses the text column', () => {
    expect(guessTextColumn(['id', 'Review'], [['1', 'x']])).toBe(1);
    expect(guessTextColumn(['id', 'body'], [['1', 'a long sentence']])).toBe(1);
  });
});
