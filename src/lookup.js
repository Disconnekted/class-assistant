// Looks a topic up on Wikipedia, which is free and needs no account. Only the topic is sent.
const { aboutFits, otherFits, photoFits, textFits, topicFits } = require('./photo-check');

const API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'ClassAssistant/0.2 (desktop app)' };

/** "how long a tadpole takes to become a frog" searches better as its main words. */
function searchWords(topic) {
  return topic.replace(/[?"“”]/g, '')
    .replace(/^(?:what|who|where|when|why|how)(?:\s+(?:is|are|was|were|does|do|did|long|many|much|far|big|old))*\s+/i, '')
    .replace(/^(?:the\s+)?(?:meaning|definition)\s+of\s+/i, '').trim();
}

/**
 * Photos that were chosen by eye for common class words: {word: [[article, address without https://], ...]}, best first.
 * The first picture of an article is often a drawing, a map, a skeleton or something from a museum.
 */
const PICKS = new Map(Object.entries(require('./photo-picks.json')));
const SINGLE = { leaves: 'leaf', wolves: 'wolf', mice: 'mouse', geese: 'goose', knives: 'knife', sheep: 'sheep', garbage: 'trash', rubbish: 'trash', bike: 'bicycle', plane: 'airplane', aeroplane: 'airplane', tv: 'television', shop: 'store', burger: 'hamburger', doughnut: 'donut', hippo: 'hippopotamus', rhino: 'rhinoceros', cellphone: 'phone', 'cell phone': 'phone', 'mobile phone': 'phone', sneakers: 'shoes', present: 'gift', couch: 'sofa', automobile: 'car', lorry: 'truck', stars: 'star', woods: 'forest' };
/** The word in the list that is meant: "potatoes" is "potato", but "leave" is not "leaf". */
function pickedWord(topic) {
  const name = topic.toLowerCase().replace(/^(?:the|an?|some)\s+/, '').replace(/\s+/g, ' ').trim();
  const forms = [name, Object.hasOwn(SINGLE, name) ? SINGLE[name] : '', /[^aeiou]ies$/.test(name) ? name.replace(/ies$/, 'y') : '', /(?:[sxzo]|ch|sh)es$/.test(name) ? name.slice(0, -2) : '', /[^s]s$/.test(name) ? name.slice(0, -1) : '', `${name}s`];
  const single = forms.find((form) => Object.hasOwn(SINGLE, form) && form === name.replace(/s$/, ''));
  return [...forms, single ? SINGLE[single] : ''].find((form) => PICKS.has(form)) ?? '';
}
function picksFor(topic) {
  return (PICKS.get(pickedWord(topic)) ?? []).map(([title, place]) => {
    const parts = place.split('/');
    return { title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, file: parts[parts.indexOf('thumb') < 0 ? parts.length - 1 : parts.length - 2], address: `https://${parts.map((part, i) => (i ? encodeURIComponent(part) : part)).join('/')}` };
  });
}
const sameFile = (file) => file.replace(/ /g, '_');

/** @param {(data: Buffer) => boolean} [looksReal] says from the pixels whether a picture is a photo
 * @param {(topic: string) => object[]} [chosen] the photos that were chosen by eye for a word */
function createLookup(fetch, { looksReal = () => true, chosen = picksFor } = {}) {
  const get = async (url) => {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Lookup failed: ${response.status}`);
    return response;
  };
  /** The article's picture, if it may be shown to children. Moving pictures are left out: nobody can check all of them. */
  const pictureOf = async (article, large) => (await photoFits(article) ? load(article.thumbnail, false, large) : null);
  const load = async (address, checked = false, large = false) => {
    // For the whole screen of a TV. An original that is smaller than that has no such size: then the usual one.
    const bigger = large && address?.replace(/\/500px-(?=[^/]*$)/, '/960px-');
    if (bigger && bigger !== address) { const picture = await load(bigger, checked).catch(() => null); if (picture) return picture; }
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(address ?? '')) return null;
    const response = await get(address), type = response.headers.get('content-type') ?? '';
    if (!/^image\/(png|jpeg|webp)/.test(type)) return null;
    const data = Buffer.from(await response.arrayBuffer());
    return checked || looksReal(data) ? `data:${type};base64,${data.toString('base64')}` : null;
  };
  /** The other photos in an article that name the thing, those that say least besides it first. */
  const othersOf = async (title, topic) => {
    const query = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', titles: title, redirects: '1', generator: 'images', gimlimit: '100', prop: 'imageinfo',
      iiprop: 'url|size|extmetadata', iiurlwidth: '500', iiextmetadatafilter: 'Categories|ImageDescription|Assessments',
    });
    const { query: found } = await (await get(`${API}?${query}`)).json();
    return (found?.pages ?? []).map(({ title: file, imageinfo: [info] = [] }) => ({
      file: file.replace(/^File:/, ''), address: info?.thumburl ?? '', width: info?.width ?? 0, height: info?.height ?? 0,
      description: String(info?.extmetadata?.ImageDescription?.value ?? '').replace(/<[^>]*>/g, ' '), categories: String(info?.extmetadata?.Categories?.value ?? '').replace(/\|/g, ', '),
      praised: /featured|quality|valued/i.test(info?.extmetadata?.Assessments?.value ?? ''),
    })).filter((one) => otherFits(topic, one)).sort((a, b) => b.praised - a.praised || a.file.length - b.file.length);
  };
  const ask = async (which) => {
    const query = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', ...which, prop: 'extracts|pageimages|info|description|categories', exintro: '1', explaintext: '1', exsentences: '3', exlimit: 'max',
      piprop: 'thumbnail|name', pithumbsize: '500', inprop: 'url', cllimit: 'max', clshow: '!hidden',
    });
    const { query: found } = await (await get(`${API}?${query}`)).json();
    return (found?.pages ?? []).filter(({ missing }) => !missing).sort((a, b) => a.index - b.index).map(({ title, extract, fullurl, thumbnail, pageimage, description, categories }) => ({
      title, text: (extract ?? '').trim(), url: fullurl, description: description ?? '', categories: (categories ?? []).map((one) => one.title.replace(/^Category:/, '')), file: pageimage ?? '', thumbnail: thumbnail?.source ?? '',
    }));
  };

  /** Articles about a topic, best first. Those that don't suit children are left out. */
  const lookup = async (topic) => {
    const articles = (await ask({ generator: 'search', gsrsearch: searchWords(topic) || topic, gsrlimit: '4' })).filter(textFits);
    return Promise.all(articles.map(async (article) => ({ title: article.title, text: article.text, url: article.url, picture: await pictureOf(article).catch(() => null) })));
  };
  /**
   * One photo of exactly this thing, or `unfit` if it can't be sure that one shows it and suits children.
   * @param {string[]} [not] files that were turned down in class
   * @returns {Promise<{picture, title, url, file} | {unfit: true}>}
   */
  const photo = async (topic, turnedDown = [], large = false) => {
    const not = turnedDown.map(sameFile);
    let broken = null; // a download that failed says nothing about the photo
    const safely = (loading) => loading.catch((error) => { broken = error; return null; });
    for (const { address, ...about } of chosen(topic)) {
      if (not.includes(about.file)) continue;
      const picture = await safely(load(address, true, large));
      if (picture) return { picture, ...about };
      if (broken && !/: 404$/.test(broken.message)) throw broken; // no connection: the next one would fail too
      broken = null;
    }
    const fits = await topicFits(topic);
    if (fits === 'unfit') return { unfit: true };
    const name = topic.replace(/^(?:the|a|an|some)\s+/i, '').trim();
    const single = name.replace(/([^s])s$/i, '$1');
    const none = () => { if (broken) throw broken; return { unfit: true }; };
    // The article with this very name: a search would also find people, films and stories.
    for (const title of new Set([name, single])) {
      const [article] = await ask({ titles: title[0].toUpperCase() + title.slice(1), redirects: '1' });
      if (!article) continue;
      const about = { title: article.title, url: article.url };
      // "Fast food" may lead to "Fast-food restaurant"; that one is judged by its own name and kind.
      const picture = not.includes(sameFile(article.file)) ? null : await safely(pictureOf(article, large));
      if (picture) return { picture, ...about, file: article.file };
      // The first picture is a drawing, or not wanted. Only a thing that surely suits children gets another one.
      if (!article.file) continue;
      if (fits !== 'fine' || !await aboutFits(article)) return none();
      for (const other of (await othersOf(article.title, name)).filter(({ file }) => !not.includes(sameFile(file)) && sameFile(file) !== sameFile(article.file)).slice(0, 4)) {
        const found = await safely(load(other.address, false, large));
        if (found) return { picture: found, ...about, file: other.file };
      }
      return none();
    }
    return none();
  };
  return Object.assign(lookup, { photo });
}

const SEVERAL = new Set(['gift', 'letter', 'space', 'wave', 'ring', 'seal', 'plate', 'star', 'iron', 'key', 'game', 'tablet', 'glass', 'store', 'fly']); // "the present day", "the plates move"
/** Whether a word that stands in a passage surely means the thing in the chosen photo. */
const isPicked = (topic) => Boolean(pickedWord(topic)) && !SEVERAL.has(pickedWord(topic));
/** One name for all forms of a word. */
const photoKey = (topic) => pickedWord(topic) || topic.toLowerCase().replace(/^(?:the|an?|some)\s+/, '').replace(/([^s])s$/, '$1');

module.exports = { createLookup, isPicked, photoKey, searchWords };
