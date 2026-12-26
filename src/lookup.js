// Looks a topic up on Wikipedia, which is free and needs no account. Only the topic is sent.
const { photoFits, textFits, topicFits } = require('./photo-check');

const API = 'https://en.wikipedia.org/w/api.php';
const HEADERS = { 'User-Agent': 'ClassAssistant/0.2 (desktop app)' };

/** "how long a tadpole takes to become a frog" searches better as its main words. */
function searchWords(topic) {
  return topic.replace(/[?"“”]/g, '')
    .replace(/^(?:what|who|where|when|why|how)(?:\s+(?:is|are|was|were|does|do|did|long|many|much|far|big|old))*\s+/i, '')
    .replace(/^(?:the\s+)?(?:meaning|definition)\s+of\s+/i, '').trim();
}

function createLookup(fetch) {
  const get = async (url) => {
    const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error(`Lookup failed: ${response.status}`);
    return response;
  };
  /** The article's picture, if it may be shown to children. Moving pictures are left out: nobody can check all of them. */
  const pictureOf = async (article) => {
    if (!/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(article.thumbnail) || !await photoFits(article)) return null;
    const response = await get(article.thumbnail), type = response.headers.get('content-type') ?? '';
    return /^image\/(png|jpeg|webp)/.test(type) ? `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}` : null;
  };
  const ask = async (which) => {
    const query = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', ...which, prop: 'extracts|pageimages|info|description|categories', exintro: '1', explaintext: '1', exsentences: '3', exlimit: 'max',
      piprop: 'thumbnail|name', pithumbsize: '480', inprop: 'url', cllimit: 'max', clshow: '!hidden',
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
   * One photo of exactly this thing, or `unfit` if it can't be sure that one suits children.
   * @returns {Promise<{picture, title, url} | {unfit: true}>}
   */
  const photo = async (topic) => {
    const fits = await topicFits(topic);
    if (fits === 'unfit') return { unfit: true };
    const name = topic.replace(/^(?:the|a|an|some)\s+/i, '').trim();
    const single = name.replace(/([^s])s$/i, '$1');
    // The article with this very name: a search would also find people, films and stories.
    for (const title of new Set([name, single])) {
      const [article] = await ask({ titles: title[0].toUpperCase() + title.slice(1), redirects: '1' });
      if (!article) continue;
      // "Fast food" may lead to "Fast-food restaurant"; that one is judged by its own name and kind.
      const picture = await pictureOf(article);
      if (picture) return { picture, title: article.title, url: article.url };
      if (article.file) return { unfit: true };
    }
    return { unfit: true };
  };
  return Object.assign(lookup, { photo });
}

module.exports = { createLookup, searchWords };
