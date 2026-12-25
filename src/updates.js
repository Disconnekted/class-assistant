// Small updates: the app's own files in one packed file, found on the updates page.
// boot.js starts them. `needs` is the program they were made for: when the toolkit, libraries or models change, raise it
// here, and people need the full download once.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { gunzipSync } = require('node:zlib');

const NEEDS = 1;
const FEED = 'https://raw.githubusercontent.com/Disconnekted/class-assistant/main/updates/latest.json'; // {version, needs, notes, url, sha256}
const VERSION = /^\d+\.\d+\.\d+$/;
const ALLOWED = /^(?:package\.json|(?:src|sample)\/[\w .-]+(?:\/[\w .-]+)*)$/;

const compare = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; };

/** Reads an update and checks it. */
function open(packed) {
  let update;
  try { update = JSON.parse(gunzipSync(packed, { maxOutputLength: 50e6 })); } catch { throw new Error('That update file is damaged. Please download it again.'); }
  const { version, needs, files } = update;
  if (!VERSION.test(version) || !files?.['src/main.js'] || !Object.keys(files).every((name) => ALLOWED.test(name) && !name.split('/').some((part) => /^\.+$/.test(part)))) throw new Error('That is not a Class Assistant update.');
  if (needs !== NEEDS) throw new Error(`Version ${version} is a big one and needs the full download.`);
  return update;
}

/** @param {{version: string, folder: string, fetch: typeof fetch, feed?: string}} options */
function createUpdates({ version: current, folder, fetch, feed = FEED }) {
  const isNew = (version) => VERSION.test(version) && compare(version, current) > 0;
  const gaveUp = async () => { try { return JSON.parse(await fs.readFile(path.join(folder, 'state.json'), 'utf8')).tries ?? {}; } catch { return {}; } };

  async function online() {
    if (!feed) return null;
    const response = await fetch(feed, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`The updates page answered ${response.status}.`);
    const { version, needs, notes, url, sha256 } = await response.json();
    return isNew(version) ? { version, notes, url, sha256, big: needs !== NEEDS } : null;
  }

  /** The newest update there is, or null. `problem` is set if the internet could not be asked. */
  async function check() {
    let problem;
    const found = await online().catch((error) => { problem = error.message; return null; });
    const tries = await gaveUp();
    return { current, found: found && !(tries[found.version] >= 2) ? found : null, problem };
  }

  /** Puts the newest update in place, to be used from the next start. */
  async function install() {
    const { found } = await check();
    if (!found) throw new Error('There is no update to install.');
    if (found.big) throw new Error(`Version ${found.version} is a big one and needs the full download.`);
    if (new URL(found.url).protocol !== 'https:') throw new Error('The update has an unsafe address.');
    const response = await fetch(found.url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw new Error(`The update could not be downloaded (${response.status}).`);
    const packed = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(packed).digest('hex') !== found.sha256) throw new Error('The update arrived damaged. Please try again.');
    const update = open(packed);
    if (update.version !== found.version) throw new Error('That is not the update it says it is.');
    const place = path.join(folder, update.version), making = `${place}.new`;
    await fs.rm(making, { recursive: true, force: true });
    for (const [name, content] of Object.entries(update.files)) {
      const file = path.join(making, ...name.split('/'));
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, Buffer.from(content, 'base64'));
    }
    await fs.rm(place, { recursive: true, force: true });
    await fs.rename(making, place);
    return update.version;
  }

  /** Removes updates older than the one in use, except the one before it, and what a failed or broken-off update left. Runs when the app starts. */
  async function tidy() {
    const tries = await gaveUp();
    for (const name of await fs.readdir(folder).catch(() => [])) if (/^\d+\.\d+\.\d+\.new$/.test(name) || (isNew(name) && tries[name] >= 2)) await fs.rm(path.join(folder, name), { recursive: true, force: true });
    const old = (await fs.readdir(folder).catch(() => [])).filter((name) => VERSION.test(name) && compare(name, current) < 0).sort(compare);
    for (const name of old.slice(0, -1)) await fs.rm(path.join(folder, name), { recursive: true, force: true });
  }
  return { check, install, tidy };
}

module.exports = { createUpdates, open, compare, NEEDS };
