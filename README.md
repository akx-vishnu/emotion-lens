<div align="center">

# 🔍 Emotion Lens

**What does your text _feel_ like?** Emotion detection that runs entirely in your browser.

[![Live demo](https://img.shields.io/badge/Live_demo-open-4f46e5)](https://emotion-lens-akshaj.vercel.app)
[![CI](https://github.com/akx-vishnu/emotion-lens/actions/workflows/ci.yml/badge.svg)](https://github.com/akx-vishnu/emotion-lens/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green)](LICENSE)

No server · No API key · No sign-up · Your text never leaves your device

</div>

![Text analysis with an emotion summary, score bars and a sentence breakdown](docs/screenshot.png)

## Features

**Single text**
- Scores for seven emotions: joy, surprise, neutral, sadness, fear, anger and disgust
- Headline emotion with a plain-language note on how clear the signal is
- Colour-coded mix bar, ranked score bars and a sentence-by-sentence breakdown
- One-click examples, copy summary, download JSON, `Ctrl`/`Cmd` + `Enter`

**Batch CSV**
- Drag and drop or choose a file (up to 500 rows, 2 MB), or try the built-in sample data
- Picks the text column for you, shows progress, and can be stopped part-way
- Overall emotion mix, filter by emotion, and download of all scores as CSV

**Everywhere**
- Light, dark and system themes
- Mobile layout, keyboard navigation and reduced-motion support

## Screenshots

| Batch CSV | Mobile |
| --- | --- |
| <img src="docs/batch-light.png" alt="Batch results table with an emotion mix bar" width="560"> | <img src="docs/mobile.png" alt="Results on a phone" width="240"> |

![Home page in the light theme](docs/home-light.png)

## How it works

```mermaid
flowchart LR
  A[Your text] --> B[Split into sentences]
  B --> C[Web Worker: Transformers.js]
  C --> D[Scores for 7 emotions]
  D --> E[Summary, bars, breakdown]
  H[(Hugging Face)] -. model, first visit only .-> C
```

A quantized [ONNX build](https://huggingface.co/onnx-community/emotion-english-distilroberta-base-ONNX) of
[Emotion English DistilRoBERTa](https://huggingface.co/j-hartmann/emotion-english-distilroberta-base) runs in a
Web Worker through [Transformers.js](https://huggingface.co/docs/transformers.js). The first analysis downloads about
83 MB; the browser then caches it.

Text up to 1,000 characters is scored as a whole. Longer text is the length-weighted average of its sentences.

## Tech stack

Vanilla JavaScript · Vite · Transformers.js (ONNX Runtime WebAssembly) · Vitest · oxlint · GitHub Actions · Vercel

## Run locally

Needs Node 20 or newer.

```bash
git clone https://github.com/akx-vishnu/emotion-lens.git
cd emotion-lens
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests with a fake classifier (no model download) |
| `npm run build` | Static site in `dist/` |
| `npm run preview` | Serve the build with the production security headers |

## Project structure

```
index.html          page markup
src/main.js         UI: input, results, CSV batch, theme
src/analysis.js     sentence splitting, averaging, wording (pure)
src/csv.js          CSV parsing and safe export (pure)
src/worker.js       loads and runs the model off the main thread
src/style.css       themes and layout
tests/              unit tests
vercel.json         Content-Security-Policy and other headers
```

## Deploy your own

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fakx-vishnu%2Femotion-lens)

It is a static site, so it fits Vercel's free Hobby plan (non-commercial use). Vercel detects Vite automatically and no
environment variables are needed.

## Privacy and security

- Text and CSV files are processed in the tab and are not uploaded or stored.
- The only things saved in your browser are the cached model and your theme choice.
- Model files come from Hugging Face, pinned to a fixed revision.
- A Content-Security-Policy limits which hosts the page may contact.
- CSV exports neutralise cells that spreadsheet apps would run as formulas.

## Limitations

- English only.
- Sarcasm, negation and mixed feelings are often misread.
- Scores are estimates and should not be used to make decisions about people.
- The first visit is slow on a slow connection, and older phones may struggle.

## Credits and license

The code is [MIT licensed](LICENSE). The model is by Jochen Hartmann ("Emotion English DistilRoBERTa-base", 2022) and
is not covered by this license; its model card states no license, so check with the author before commercial use.

Built by [Akshaj V Nair](https://akshajvnair.vercel.app). It began as the final project of IBM's AI application development course, which used Flask and a

[![GitHub: akx-vishnu](https://img.shields.io/badge/GitHub-akx--vishnu-181717?logo=github)](https://github.com/akx-vishnu)
Watson NLP endpoint.
