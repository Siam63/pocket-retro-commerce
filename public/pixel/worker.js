import { env, pipeline } from './runtime-v1/transformers.min.js';
import { matchSemantic } from './retrieval.js?v=8f4679c5ca57';

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = new URL('./models-v1/', import.meta.url).href;
env.useBrowserCache = true;
env.backends.onnx.wasm.wasmPaths = new URL('./runtime-v1/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;

let model;
self.onmessage = async ({ data }) => {
  const { serial, query, keywordIds } = data;
  try {
    model ??= Promise.all([
      pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8', device: 'wasm' }),
      fetch(new URL('./faq-embeddings-v5.json', import.meta.url)).then(response => {
        if (!response.ok) throw new Error('FAQ index unavailable');
        return response.json();
      }),
    ]);
    const [extract, rows] = await model;
    if (!query) return self.postMessage({ ready: true });
    const output = await extract(query, { pooling: 'mean', normalize: true });
    self.postMessage({ serial, id: matchSemantic(output.data, rows, keywordIds) });
  } catch {
    self.postMessage({ serial, unavailable: true });
  }
};
