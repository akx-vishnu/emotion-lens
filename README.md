# Emotion Lens

[![CI](https://github.com/akx-vishnu/emotion-lens/actions/workflows/ci.yml/badge.svg)](https://github.com/akx-vishnu/emotion-lens/actions/workflows/ci.yml)

Detect emotions in English text, privately in your browser. No server, no API key, no cost per request.

**Live demo:** https://emotion-lens-kohl.vercel.app

![Emotion Lens showing scores for a piece of text](docs/screenshot.jpg)

## Features

- Scores for joy, surprise, neutral, sadness, fear, anger and disgust
- Sentence-by-sentence breakdown for longer text
- CSV batch analysis (up to 500 rows) with downloadable results
- Your text stays on your device
- Light and dark themes, works on mobile

## How it works

[Transformers.js](https://huggingface.co/docs/transformers.js) runs a quantized
[ONNX build](https://huggingface.co/onnx-community/emotion-english-distilroberta-base-ONNX) of
[Emotion English DistilRoBERTa](https://huggingface.co/j-hartmann/emotion-english-distilroberta-base)
in a Web Worker. The first visit downloads the model (about 83 MB); the browser then caches it.

## Run locally

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the unit tests with a fake classifier (no model download). `npm run build` writes the static site to `dist/`.

## Limitations

- English only.
- Sarcasm, negation and mixed feelings are often misread.
- Scores are estimates and should not be used to make decisions about people.

## Credits and license

The code is MIT licensed. The model is by Jochen Hartmann ("Emotion English DistilRoBERTa-base", 2022) and is not
covered by this license; its model card states no license, so check with the author before commercial use.

Built by Akshaj V Nair. It began as the final project of IBM's AI application development course, which used
Flask and a Watson NLP endpoint.
