// The parts of a long word that mean something: un + comfort + able. Only where it is sure, because a wrong part teaches something wrong.

const PREFIXES = {
  un: { means: 'not', of: ['adjective', 'verb'], never: /^(?:unit|union|under|until|unless)/ },
  in: { means: 'not', only: /^(?:visible|correct|complete|direct|dependen|active|adequate|appropriate|capable|convenien|definite|effective|efficien|expensive|experienc|formal|frequent|significant|secure|sensitive|sufficien|justice|equal|ability|accurate|human|edible|finite|valid|credible)/ },
  im: { means: 'not', only: /^(?:possib|matur|perfect|polite|patien|mobile|moral|practical|proper|balance|mortal|measur)/ },
  il: { means: 'not', only: /^(?:legal|logical|legible|literate)/ },
  ir: { means: 'not', only: /^(?:regular|responsib|rational|relevan|resist|replace)/ },
  dis: { means: 'not, the opposite', only: /^(?:appear|agree|like|honest|connect|obey|order|able|advantage|belie|respect|comfort|satisf|trust|approv|continu|loyal|organiz|pleas|similar|allow)/ },
  re: { means: 'again', only: /^(?:writ|wrote|read(?!y)|buil[dt]|us[ei]|play|start|open|nam[ei]|tell|told|think|thought|do(?:es|ne|ing)?$|mak[ei]|made|fill|cycl|heat|appear|arrang|count|join|load|paint|pay|paid|plant|send|sent|visit|creat|consider|discover|charg|organi|train|try|tried|wrap|connect|enter|unite|born|new|product|usable)/ },
  mis: { means: 'wrongly', only: /^(?:understand|understood|lead|behav|spell|place|take|use|judg|read|calculat|inform|treat|trust|pronounc)/ },
  pre: { means: 'before', only: /^(?:view|heat|histor|school|pay|cook|teen|test|war)/ },
  over: { means: 'too much', of: ['verb', 'adjective'], says: /\b(?:too|excess\w*|more\s+than)\b/i },
  under: { means: 'under', only: /^(?:ground|water|line|wear|foot|sea)/ },
  inter: { means: 'between', only: /^(?:national|act|change|continental|net|connect)/ },
  sub: { means: 'under', only: /^(?:way|marine|title|heading|zero|soil)/ },
  super: { means: 'very big, very good', only: /^(?:market|hero|star|man|power)/ },
  trans: { means: 'across', only: /^(?:port|plant|atlantic|continental|form)/ },
  mid: { means: 'middle', only: /^(?:night|day|summer|way|week)/ },
  non: { means: 'not', of: ['adjective', 'noun'], only: /^(?:fiction|stop|sense|living|smok|violent)/ },
};
const UNDOES = /^(?:tie|lock|pack|dress|do|fold|wrap|cover|load|plug|zip|button|roll|wind|hook|screw|tangle|buckle|fasten|seal|veil)(?:s|ing)?$/; // "untie" is not "not tie"
const GREEK = { photo: 'light', tele: 'far away', micro: 'very small', bio: 'life', geo: 'the earth', thermo: 'heat', hydro: 'water', astro: 'stars', auto: 'by itself', peri: 'around', kilo: 'a thousand', centi: 'a hundredth' };
const ROOTS = { synthesis: 'putting together', graph: 'something written or drawn', graphy: 'writing or drawing', graphic: 'about pictures', grapher: 'a person who draws or takes pictures', scope: 'something to look with', phone: 'sound', logy: 'the study of', logist: 'a person who studies', logical: 'about the study of', meter: 'something to measure with', sphere: 'a ball', mobile: 'moving', vision: 'seeing', naut: 'a sailor', nomy: 'the laws of', nomer: 'a person who studies', gram: 'something written', wave: 'a wave', matic: 'working', power: 'power', electric: 'electric' };
const SUFFIXES = {
  able: { means: 'can be, good for', of: ['verb', 'noun'], as: 'adjective' },
  ful: { means: 'full of', of: ['noun', 'verb'], short: true, never: /^(?:grateful|awful)/ },
  less: { means: 'without', of: ['noun', 'verb'], short: true, never: /^(?:unless|bless)/ },
  ness: { means: 'being like this', of: ['adjective'], never: /^business/ },
  ly: { means: 'in this way', of: ['adjective'], as: 'adverb' },
  ment: { means: 'an action, or its result', of: ['verb'], never: /^(?:environment|department|apartment|compartment)/ },
  ation: { means: 'an action, or its result', of: ['verb'], never: /^education/ },
  ion: { means: 'an action, or its result', of: ['verb'], never: /^(?:station|nation|ration|position|question|opinion|vacation|mention|caption|passion|fashion|mission|champion|compassion|companion|pension|tension|version|transition|session|region)/ },
  er: { means: 'a person or thing that does it', of: ['verb'], says: /\b(?:someone|somebody|person|who|worker|device|machine|tool|player)\b/i, short: true, never: /^(?:letter|matter|number|corner)/ },
  or: { means: 'a person or thing that does it', of: ['verb'], only: /^(?:act|direct|visit|invent|sail|edit|collect|conduct|instruct|creat|translat|operat|govern|invest|inspect|project|generat|calculat|refrigerat|elevat|navigat|investigat|educat|decorat|narrat|illustrat|protect|construct|demonstrat|animat|survey)ors?$/, short: true },
  ist: { means: 'a person who does this', of: ['noun', 'verb'], only: /^(?:art|pian|violin|guitar|harp|tour|journal|cycl|novel|cartoon|motor|biolog|psycholog|econom|special|flut)ists?$/ },
  ous: { means: 'full of, having', of: ['noun'], as: 'adjective', only: /^(?:danger|fam|poison|adventur|humor|humour|mountain|courage|outrage|glori|mysteri|joy|luxuri|thunder|marvel|venom|ruin|hazard|harmoni)ous/ },
  al: { means: 'about', of: ['noun'], as: 'adjective', never: /^(?:mineral|several|general|material|signal|medal|metal|total|final|capital|animal|local|loyal)/ },
  ity: { means: 'being like this', of: ['adjective'] },
};
const ENDINGS = { ing: ['happening now', 'verb'], ed: ['in the past', 'verb'], est: ['the most', 'adjective'], er: ['more', 'adjective'], s: ['more than one', 'noun'], es: ['more than one', 'noun'] };

/** The word that is left without an ending: "happi" is "happy", "danc" is "dance", "runn" is "run". */
const wholeOf = (left, ending) => [left, ...(/^[aeiou]/.test(ending) ? [`${left}e`] : []), left.replace(/i$/, 'y'), ...(/([^aeiouls])\1$/.test(left) && /^[aeiou]/.test(ending) ? [left.slice(0, -1)] : [])];

/**
 * @param {string} word @param {(words: string[]) => Promise<{word, part, meaning}[][]>} look everyday meanings of words, the usual one first; none for what is not a word
 * @returns {Promise<{text: string, means: string}[] | null>} the parts in order, as they are written; null if none are sure. `means` is '' for the word in the middle.
 */
export async function meaningParts(word, look) {
  word = word.toLowerCase();
  if (!/^[a-z]{5,}$/.test(word)) return null;
  for (const [start, means] of Object.entries(GREEK)) {
    const rest = word.startsWith(start) && word.slice(start.length);
    if (rest && ROOTS[rest]) return [{ text: start, means }, { text: rest, means: ROOTS[rest] }];
  }
  const kinds = async (one) => { const [senses] = await look([one]); return senses.length ? { first: senses[0], parts: new Set(senses.map(({ part }) => part)), says: senses.map(({ meaning }) => meaning).join(' ') } : null; };
  /** The first of some words that is one, and is used as one of these parts of speech. */
  const asOne = async (options, of) => { for (const one of new Set(options)) if (one.length > 2) { const known = await kinds(one); if (known && of.some((part) => known.parts.has(part))) return { one, known }; } return null; };

  async function front(rest, depth = 0) {
    const own = depth ? null : await kinds(rest);
    for (const [start, { means: usual, of, only, says, never }] of Object.entries(PREFIXES)) {
      const base = rest.startsWith(start) && rest.slice(start.length), means = start === 'un' && UNDOES.test(base) ? 'the opposite action' : usual;
      if (!base || base.length < 3 || never?.test(rest) || (only && !only.test(base)) || (says && !says.test(own?.says ?? ''))) continue;
      const inner = await back(base);
      if (inner && !only && of && !(await kindOf(base, of))) continue;
      if (inner) return [{ text: start, means }, ...inner];
      if (only || await asOne([base], of ?? ['noun', 'verb', 'adjective'])) if ((await kinds(base)) || only) return [{ text: start, means }, { text: base, means: '' }];
    }
    return null;
  }
  const kindOf = async (base, of) => Boolean(await asOne([base], of));
  async function back(rest) {
    const own = await kinds(rest);
    if (!own) for (const [end, [means, part]] of Object.entries(ENDINGS)) {
      const left = rest.endsWith(end) && rest.slice(0, -end.length), base = left && left.length > 2 && await asOne(wholeOf(left, end), [part]);
      if (base) { const inner = await front(base.one, 1) ?? await back(base.one); return inner && spelled(inner, left) ? [...spelled(inner, left), { text: end, means }] : [{ text: left, means: base.one === left ? '' : base.one }, { text: end, means }]; }
    }
    for (const [end, { means, of, as, says, short, never, only }] of Object.entries(SUFFIXES)) {
      const left = rest.endsWith(end) && rest.slice(0, -end.length);
      if (!left || left.length < (short ? 3 : 4) || never?.test(rest) || (only && !only.test(rest)) || (own && as && !own.parts.has(as)) || (says && !says.test(own?.first.meaning ?? ''))) continue;
      const base = await asOne(wholeOf(left, end), of);
      if (!base || (end === 'ion' && base.one.length < 5)) continue;
      const inner = await front(base.one, 1) ?? await back(base.one);
      return inner && spelled(inner, left) ? [...spelled(inner, left), { text: end, means }] : [{ text: left, means: base.one === left ? '' : base.one }, { text: end, means }];
    }
    return null;
  }
  /** The parts of "happiness" inside "unhappiness", as they are written there. Null if the spelling changed too much. */
  function spelled(parts, left) {
    const all = parts.map(({ text }) => text).join('');
    if (all === left) return parts;
    const last = parts.at(-1);
    if (last.means || Math.abs(all.length - left.length) > 1 || all.slice(0, -1) !== left.slice(0, all.length - 1)) return null; // "happy" and "happi", "believe" and "believ"
    return [...parts.slice(0, -1), { text: left.slice(all.length - last.text.length), means: last.text }];
  }

  return await front(word) ?? await back(word);
}

/** A guess at the syllables of a word that no list has, such as a name. */
export function guessSyllables(word) {
  const parts = word.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]+$|[^aeiouy](?=[^aeiouy]))?/gi);
  if (!parts || parts.join('').length !== word.length) return [word];
  if (parts.length > 1 && /^[^aeiouy]e$/i.test(parts.at(-1))) parts.splice(-2, 2, parts.at(-2) + parts.at(-1)); // the "e" at the end is silent
  // "jumped", "makes": nobody says that "e".
  if (parts.length > 1 && (/^[^aeiouytd]+ed$/i.test(parts.at(-1)) || (/^[^aeiouy]+es$/i.test(parts.at(-1)) && !/(?:[sxzcg]|ch|sh)es$/i.test(parts.at(-1))))) parts.splice(-2, 2, parts.at(-2) + parts.at(-1));
  return parts;
}
