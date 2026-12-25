// Writes src/ai-engine.json: the files of the AI engine that the app downloads, with their fingerprints.
// Usage: node tools/ai-engine.mjs <folder where "npm install node-llama-cpp" was run>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const { packages } = JSON.parse(readFileSync(path.join(process.argv[2], 'package-lock.json'), 'utf8'));
const NATIVE = { 'win-x64': 'win32', 'win-x64-vulkan': 'win32', 'linux-x64': 'linux' }; // Linux is for the tests
const files = Object.entries(packages).filter(([name]) => name).flatMap(([name, { resolved, integrity, optional }]) => {
  const native = name.match(/^node_modules\/@node-llama-cpp\/(.+)$/)?.[1];
  if (native ? !NATIVE[native] : optional) return [];
  if (!resolved.startsWith('https://registry.npmjs.org/') || !integrity.startsWith('sha512-')) throw new Error(`Unexpected source of ${name}`);
  return [{ to: name, url: resolved, integrity, ...(native && { platform: NATIVE[native] }) }];
});
writeFileSync('src/ai-engine.json', `${JSON.stringify({ version: packages['node_modules/node-llama-cpp'].version, files }, null, 1)}\n`);
console.log(`${files.length} packages`);
