import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { groups } from '../public/pixel/faq-knowledge.js';

// Install @huggingface/transformers@3.8.1 in a scratch directory and set PIXEL_TRANSFORMERS to its Node entry point.
const { env, pipeline } = await import(process.env.PIXEL_TRANSFORMERS || '@huggingface/transformers');
env.allowRemoteModels = false;
env.localModelPath = fileURLToPath(new URL('../public/pixel/models-v1/', import.meta.url));
const extract = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
const entries = groups.flatMap(group => group.entries);
const rows = [];
for (const entry of entries) {
  const questions = [...new Set([entry.question, ...entry.aliases, entry.legacy?.question].filter(Boolean))];
  const embeddings = await extract(questions, { pooling: 'mean', normalize: true });
  rows.push({ id: entry.id, vectors: embeddings.tolist().map(row => row.map(value => Number(value.toFixed(6)))) });
}
await extract.dispose();
await writeFile(new URL('../public/pixel/faq-embeddings-v2.json', import.meta.url), JSON.stringify(rows) + '\n');
