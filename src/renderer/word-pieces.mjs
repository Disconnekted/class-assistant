/** Splits text the way BERT models expect: lowercase words, broken into known pieces. */
export function createTokenizer(vocabulary, longest = 128) {
  const ids = new Map(vocabulary.split('\n').map((piece, i) => [piece, i]));
  const unknown = ids.get('[UNK]'), start = ids.get('[CLS]'), end = ids.get('[SEP]');
  return (text) => {
    const words = text.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];
    const found = [start];
    for (const word of words) {
      const pieces = [];
      for (let from = 0; from < word.length;) {
        let to = word.length, id;
        for (; to > from; to--) if ((id = ids.get((from ? '##' : '') + word.slice(from, to))) !== undefined) break;
        if (id === undefined || to === from) { pieces.length = 0; pieces.push(unknown); break; }
        pieces.push(id);
        from = to;
      }
      if (found.length + pieces.length >= longest) break;
      found.push(...pieces);
    }
    return [...found, end];
  };
}
