// Looks a topic up on Wikipedia, which is free and needs no account. Only the topic is sent.
const { otherFits, photoFits, textFits, topicFits } = require('./photo-check');

const API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'ClassAssistant/0.2 (desktop app)' };

/** "how long a tadpole takes to become a frog" searches better as its main words. */
function searchWords(topic) {
  return topic.replace(/[?"“”]/g, '')
    .replace(/^(?:what|who|where|when|why|how)(?:\s+(?:is|are|was|were|does|do|did|long|many|much|far|big|old))*\s+/i, '')
    .replace(/^(?:the\s+)?(?:meaning|definition)\s+of\s+/i, '').trim();
}

/** @param {(data: Buffer) => boolean} [looksReal] says from the pixels whether a picture is a photo */
function createLookup(fetch, { looksReal = () => true } = {}) {
  const get = async (url) => {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Lookup failed: ${response.status}`);
    return response;
  };
  /** The article's picture, if it may be shown to children. Moving pictures are left out: nobody can check all of them. */
  const pictureOf = async (article) => (await photoFits(article) ? load(article.thumbnail) : null);
  const load = async (address) => {
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(address ?? '')) return null;
    const response = await get(address), type = response.headers.get('content-type') ?? '';
    if (!/^image\/(png|jpeg|webp)/.test(type)) return null;
    const data = Buffer.from(await response.arrayBuffer());
    return looksReal(data) ? `data:${type};base64,${data.toString('base64')}` : null;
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
  const photo = async (topic, not = []) => {
    const fits = await topicFits(topic);
    if (fits === 'unfit') return { unfit: true };
    const name = topic.replace(/^(?:the|a|an|some)\s+/i, '').trim();
    const single = name.replace(/([^s])s$/i, '$1');
    // The article with this very name: a search would also find people, films and stories.
    for (const title of new Set([name, single])) {
      const [article] = await ask({ titles: title[0].toUpperCase() + title.slice(1), redirects: '1' });
      if (!article) continue;
      const about = { title: article.title, url: article.url };
      // "Fast food" may lead to "Fast-food restaurant"; that one is judged by its own name and kind.
      const picture = not.includes(article.file) ? null : await pictureOf(article).catch(() => null);
      if (picture) return { picture, ...about, file: article.file };
      // The first picture is a drawing, or not wanted. Only a thing that surely suits children gets another one.
      if (fits !== 'fine' || !textFits(article)) { if (article.file) return { unfit: true }; continue; }
      for (const other of (await othersOf(article.title, name)).filter(({ file }) => !not.includes(file) && file.replace(/ /g, '_') !== article.file).slice(0, 4)) {
        const found = await load(other.address).catch(() => null);
        if (found) return { picture: found, ...about, file: other.file };
      }
      return { unfit: true };
    }
    return { unfit: true };
  };
  return Object.assign(lookup, { photo });
}

module.exports = { createLookup, searchWords };
