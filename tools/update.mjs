// Packs the app's own files into a small update. Usage: node tools/update.mjs [folder]
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const { NEEDS, open } = createRequire(import.meta.url)('../src/updates.js');
const out = process.argv[2] ?? 'dist';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const inside = (folder) => readdirSync(folder).flatMap((name) => { const file = `${folder}/${name}`; return statSync(file).isDirectory() ? inside(file) : [file]; });
const names = ['package.json', ...inside('src').filter((name) => !name.startsWith('src/models/') && name !== 'src/boot.js'), ...inside('sample')];
const packed = gzipSync(JSON.stringify({ version, needs: NEEDS, files: Object.fromEntries(names.map((name) => [name, readFileSync(name).toString('base64')])) }), { level: 9 });
open(packed);
mkdirSync(out, { recursive: true });
const file = path.join(out, `Class Assistant ${version}.update`);
writeFileSync(file, packed);
console.log(JSON.stringify({ file, bytes: packed.length, version, needs: NEEDS, sha256: createHash('sha256').update(packed).digest('hex') }, null, 2));
