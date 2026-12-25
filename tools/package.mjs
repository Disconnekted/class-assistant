// Builds the app folder for Windows (or `linux`, to test the same layout here).
// Put electron-v<version>-win32-x64.zip in ELECTRON_ZIP_DIR to skip the download.
import { packager } from '@electron/packager';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const platform = process.argv[2] ?? 'win32';
const speech = `sherpa-onnx-${platform === 'win32' ? 'win' : platform}-x64`;
if (!existsSync(`node_modules/${speech}`)) {
  // npm only installs the speech engine for the computer it runs on, so fetch the Windows one by hand.
  const { version } = (await import('sherpa-onnx-node/package.json', { with: { type: 'json' } })).default;
  const file = JSON.parse(execFileSync('npm', ['pack', `${speech}@${version}`, '--json'], { encoding: 'utf8' }))[0].filename;
  mkdirSync(`node_modules/${speech}`, { recursive: true });
  execFileSync('tar', ['xzf', file, '--strip-components=1', '-C', `node_modules/${speech}`]);
  rmSync(file);
}

const needed = execFileSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  .split('\n').filter((line) => line.includes('node_modules')).map((line) => `/${path.relative('.', line).split(path.sep).join('/')}`)
  .filter((name) => !/pdfjs-dist|onnxruntime-web|tesseract|compromise|sherpa-onnx-(linux|win|darwin)|napi-rs/.test(name));
const roots = ['/package.json', '/src', '/sample', ...needed, `/node_modules/${speech}`,
  ...['LICENSE', 'package.json', 'cmaps', 'standard_fonts', 'wasm', 'iccs', 'build/pdf.min.mjs', 'build/pdf.worker.min.mjs'].map((f) => `/node_modules/pdfjs-dist/${f}`),
  ...['LICENSE', 'package.json', 'builds/three/compromise-three.mjs'].map((f) => `/node_modules/compromise/${f}`),
  ...['package.json', 'dist/ort.wasm.min.mjs', 'dist/ort-wasm-simd-threaded.mjs', 'dist/ort-wasm-simd-threaded.wasm'].map((f) => `/node_modules/onnxruntime-web/${f}`),
  ...['LICENSE.md', 'package.json', 'dist/tesseract.esm.min.js', 'dist/worker.min.js'].map((f) => `/node_modules/tesseract.js/${f}`),
  ...['LICENSE', 'package.json', ...['', '-simd', '-relaxedsimd'].map((kind) => `tesseract-core${kind}-lstm.wasm.js`)].map((f) => `/node_modules/tesseract.js-core/${f}`)];
const wanted = (file) => !file || roots.some((root) => file === root || file.startsWith(`${root}/`) || root.startsWith(`${file}/`));

const [folder] = await packager({
  dir: '.', out: 'dist', platform, arch: 'x64', overwrite: true, prune: false, electronZipDir: platform === 'win32' ? process.env.ELECTRON_ZIP_DIR : undefined,
  ignore: (file) => !wanted(file), asar: { unpack: `{**/${speech}/**,**/src/models/**}` },
});
console.log(folder);
