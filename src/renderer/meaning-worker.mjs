// Turns sentences into lists of numbers that are alike when the meaning is alike. Runs on this computer.
// The model is all-MiniLM-L6-v2, which reads BERT word pieces.
import * as ort from '/node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';
import { createTokenizer } from './word-pieces.mjs';

ort.env.wasm.wasmPaths = '/node_modules/onnxruntime-web/dist/';
ort.env.wasm.numThreads = 1; // more would be done sooner, but for a fifth more work
const MODEL = '/src/models/meaning';
const once = (make) => { let made; return () => (made ??= make()); };
const session = (file) => once(async () => ort.InferenceSession.create(await (await fetch(`${MODEL}/${file}`)).arrayBuffer()));
const pieces = once(async () => createTokenizer(await (await fetch(`${MODEL}/vocab.txt`)).text()));
const meaning = session('model.onnx'), comparing = session('compare.onnx');

/** Runs a model on rows of {ids, second}, where `second` is where the second text starts. */
async function run(model, rows) {
  const width = Math.max(...rows.map(({ ids }) => ids.length));
  const make = (value) => new ort.Tensor('int64', BigInt64Array.from(rows.flatMap((row) => Array.from({ length: width }, (_, i) => BigInt(value(row, i))))), [rows.length, width]);
  const out = await model.run({
    input_ids: make(({ ids }, i) => ids[i] ?? 0), attention_mask: make(({ ids }, i) => (i < ids.length ? 1 : 0)),
    token_type_ids: make(({ ids, second = Infinity }, i) => (i >= second && i < ids.length ? 1 : 0)),
  });
  return { width, out: Object.values(out)[0] };
}

async function embed(texts) {
  const split = await pieces();
  const rows = texts.map((text) => ({ ids: split(text) }));
  const { width, out } = await run(await meaning(), rows);
  const size = out.dims[2];
  return rows.map(({ ids }, r) => {
    const mean = new Float32Array(size);
    for (let i = 0; i < ids.length; i++) for (let d = 0; d < size; d++) mean[d] += out.data[(r * width + i) * size + d];
    const length = Math.hypot(...mean) || 1;
    return mean.map((x) => x / length);
  });
}

/** How well each text answers the topic, read side by side. Slower, but better than comparing meanings. */
async function compare(topic, texts) {
  const split = await pieces();
  const first = split(topic);
  const scores = [];
  for (let i = 0; i < texts.length; i += 8) {
    const { out } = await run(await comparing(), texts.slice(i, i + 8).map((text) => ({ ids: [...first, ...split(text).slice(1)], second: first.length })));
    scores.push(...out.data);
  }
  return scores;
}

onmessage = async ({ data: { id, topic, texts } }) => {
  try { postMessage({ id, result: topic === undefined ? await embed(texts) : await compare(topic, texts) }); } catch (error) { postMessage({ id, error: String(error?.message ?? error) }); }
};
