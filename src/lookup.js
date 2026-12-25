// Looks a topic up on Wikipedia, which is free and needs no account. Only the topic is sent.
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
  return async (topic) => {
    const query = new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: searchWords(topic) || topic,
      gsrlimit: '4', prop: 'extracts|pageimages|info', exintro: '1', explaintext: '1', exsentences: '3', exlimit: 'max',
      piprop: 'thumbnail', pithumbsize: '480', inprop: 'url',
    });
    const { query: found } = await (await get(`${API}?${query}`)).json();
    const pages = (found?.pages ?? []).sort((a, b) => a.index - b.index);
    return Promise.all(pages.map(async ({ title, extract, fullurl, thumbnail }) => {
      let picture = null;
      if (/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(thumbnail?.source ?? '')) {
        picture = await get(thumbnail.source).then(async (response) => {
          const type = response.headers.get('content-type') ?? '';
          return /^image\/(png|jpeg|gif|webp)/.test(type) ? `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}` : null;
        }).catch(() => null);
      }
      return { title, text: (extract ?? '').trim(), url: fullurl, picture };
    }));
  };
}

module.exports = { createLookup, searchWords };
