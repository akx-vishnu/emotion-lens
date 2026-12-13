// Runs the model off the main thread so the page stays responsive.
import { pipeline, env } from '@huggingface/transformers';

env.allowLocalModels = false;

const MODEL = 'onnx-community/emotion-english-distilroberta-base-ONNX';
const REVISION = 'f4407dc20b99ae081ab2e4f089595e70c1609f59';

let classifier;

function load() {
  classifier ??= pipeline('text-classification', MODEL, {
    revision: REVISION,
    dtype: 'q8',
    progress_callback: (p) => {
      if (p.status === 'progress' && p.file.endsWith('.onnx')) {
        self.postMessage({ type: 'progress', loaded: p.loaded, total: p.total });
      }
    },
  }).catch((error) => {
    classifier = undefined; // allow a retry
    throw error;
  });
  return classifier;
}

self.onmessage = async ({ data: { id, texts } }) => {
  try {
    const model = await load();
    self.postMessage({ type: 'ready' });
    const results = [];
    for (const text of texts) {
      const [labels] = await model([text], { top_k: null });
      results.push(Object.fromEntries(labels.map(({ label, score }) => [label, score])));
    }
    self.postMessage({ type: 'result', id, results });
  } catch (error) {
    self.postMessage({ type: 'error', id, message: String(error?.message ?? error) });
  }
};
