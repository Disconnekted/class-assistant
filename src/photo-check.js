// Decides whether a photo may be shown to a class of children. The pupils see the screen at once, so in doubt there is none.
// A photo must pass twice: what was asked for is an animal, a plant, food, a place or an everyday object
// (src/photo-words.json.gz, made by tools/photo-words.mjs), and nothing Wikipedia says about it speaks against it.
const fs = require('node:fs/promises');
const { gunzipSync } = require('node:zlib');
const { fileOf } = require('./files');

let loading = null;
const load = () => (loading ??= fs.readFile(fileOf('src/photo-words.json.gz')).then((packed) => {
  const { fine, unfit } = JSON.parse(gunzipSync(packed));
  return { fine: new Set(fine), unfit: new Set(unfit) };
}).catch((error) => { loading = null; throw error; }));

// Never, wherever it is written.
const NEVER = /\b(?:sex(?:ual|uality|y)?|porn\w*|erotic\w*|nud(?:e|es|ity|ism)|naked|topless|genital\w*|penis|vagina\w*|vulva|nipples?|buttocks|masturbat\w*|prostitut\w*|brothels?|strip\s?club|fetish\w*|bdsm|condoms?|contracepti\w*|lingerie|under(?:wear|garments?)|swim(?:suits?|wear)|bikinis?|bras?|brassieres?|thongs?|loincloths?|nudists?|breast\s?feeding|rap(?:e|ist|ed)|murder\w*|massacres?|genocid\w*|holocaust|tortur\w*|execut(?:ed|ion|ions|ioner)|beheading|decapitat\w*|suicid\w*|terroris\w*|corpses?|cadavers?|mutilat\w*|gore|cocaine|heroin|cannabis|marijuana|narcotics?|opium|methamphetamine|nazi\w*|swastika|ku\s+klux)\b/i;
// Not in the name, the short description, a category or the name of the picture itself.
const NOT_NAMED = /\b(?:breasts?|blood\w*|bleed\w*|wound\w*|dead|death|died|kill\w*|slain|slay\w*|dying|die[sd]?|wars?|battles?|military|army|warships?|bombers?|bombings?|bombed|fighter|hand\s?guns?|shot\s?guns?|fight\w*|attack\w*|weapons?|guns?|rifles?|pistols?|firearms?|bombs?|bombing|missiles?|swords?|daggers?|spears?|ammunition|explosi\w*|skulls?|skelet\w*|autops\w*|dissect\w*|surg(?:ery|ical)|f(?:o)?etus|f(?:o)?etal|embryo\w*|placenta|uter\w+|womb|conception|entrails|offal|internal\s+organs?|severed|hang(?:ing|ed)|whipp(?:ed|ing)|slaves?|slavery|poison\w*|virus\w*|venereal|concentration\s+camps?|death\s+camps?|disease|infect\w*|lesions?|tumou?rs?|injur\w*|carcass\w*|slaughter\w*|butcher\w*|hunting|hunted|roadkill|taxiderm\w*|cruelty|martyr\w*|crucifi\w*|demons?|devils?|satan\w*|horror|monsters?|witch\w*|ghosts?|zomb\w*|cemeter\w*|graves?|coffins?|funeral\w*|beers?|wines?|whisk\w+|vodka|liquor|alcohol\w*|cocktails?|ales?|lagers?|brandy|rum|sake|soju|champagne|ciders?|sangria|hookahs?|bongs?|vap(?:e|ing)|drugs?|pubs?|nightclubs?|casinos?|gambling|cigar\w*|tobacco|smoking|smokers?|mating|copulat\w*|excrement|feces|faeces|dung|toilets?|vomit\w*|parasit\w*|accidents?|crash\w*|victims?|riots?|protests?|paintings?|sculptures?|statues?|films?|movies?|albums?|songs?|single\s+by|novels?|comics?|manga|anime|tv\s+series|television\s+series|singers?|rappers?|actors?|actress\w*|wrestlers?|politicians?|surnames?|given\s+names?|disambiguation)\b/i;
// These say something in a name, but not in a category ("Hell Creek fauna", "Concert band instruments", "Natural disasters").
const NOT_IN_NAME = /\b(?:saint|hell|bands?|disasters?|damage\w*|strip|fertili[sz]ed)\b/i;
// For what the word list does not know, such as hanbok, kimchi or KFC: Wikipedia must call it one of these.
const FINE_KINDS = /\b(?:animals?|mammals?|birds?|fish|reptiles?|amphibians?|insects?|dinosaurs?|dog\s+breeds?|breeds?|species|genus|plants?|flowers?|trees?|fruits?|vegetables?|dish(?:es)?|foods?|snacks?|desserts?|bread|noodles?|soups?|cakes?|cuisine|sandwich(?:es)?|soft\s+drinks?|beverages?|restaurants?|fast[\s-]food|bakery|supermarkets?|convenience\s+stores?|cit(?:y|ies)|towns?|villages?|countr(?:y|ies)|capitals?|provinces?|islands?|mountains?|volcano(?:es)?|rivers?|lakes?|waterfalls?|beach(?:es)?|deserts?|forests?|national\s+parks?|parks?|gardens?|zoos?|aquariums?|amusement\s+parks?|theme\s+parks?|landmarks?|towers?|skyscrapers?|buildings?|palaces?|bridges?|museums?|airports?|railway\s+stations?|librar(?:y|ies)|universit(?:y|ies)|schools?|stadiums?|vehicles?|cars?|aircraft|airliners?|trains?|spacecraft|planets?|galax(?:y|ies)|musical\s+instruments?|toys?|board\s+games?|ball\s+games?|clothing|clothes|garments?|costumes?|footwear|furniture|appliances?|kitchen|utensils?|tools?|school\s+suppl(?:y|ies)|stationery|smartphones?|computers?|electronics)\b/i;

// "Non-alcoholic drinks" and a file from the Tour Saint-Jacques are no reason to leave out milk and Paris.
const HARMLESS = /\bnon[\s_-]?alcoholic\b|\bplant\s+sexuality\b|\bcoral\s+skeletons\b|\bstatue\s+of\s+liberty\b|\bcolossal\s+sculpture\b|\bcocktail\s+garnishes\b|\bvessel\s+in\s+which\s+an\s+embryo\b|\bmilitary\s+music\b|\brockets\s+and\s+missiles\b|(?<![a-z])saint(?=[\s_-]+(?:jacques|petersburg|louis|paul|lawrence|helena|lucia|peters?\b))/gi;
const plain = (text) => simple(String(text ?? '').replace(/_/g, ' ').replace(HARMLESS, 'x'));
const simple = (text) => String(text ?? '').toLowerCase().replace(/[’`]/g, "'").replace(/[_–—-]+/g, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
/** "Some red pandas" may be listed as "red panda". */
const formsOf = (text) => {
  const words = simple(text).replace(/^(?:the|a|an|some|any|my|our|your)\s+/, '');
  return [...new Set([words, words.replace(/ies$/, 'y'), words.replace(/(s|x|z|ch|sh|o)es$/, '$1'), words.replace(/ves$/, 'f'), words.replace(/([^s])s$/, '$1'), words.replace(/children$/, 'child')])].filter(Boolean);
};
const sameThing = (one, other) => { const forms = formsOf(other); return formsOf(one).some((form) => forms.includes(form)); };

/** 'fine', 'unfit' or 'unknown', from the words alone. Works without the internet. */
async function topicFits(topic) {
  const { fine, unfit } = await load(), forms = formsOf(topic);
  if (!forms.length || NEVER.test(plain(topic)) || NOT_NAMED.test(plain(topic)) || NOT_IN_NAME.test(plain(topic))) return 'unfit';
  if (forms.some((form) => fine.has(form))) return 'fine';
  return forms.some((form) => unfit.has(form)) ? 'unfit' : 'unknown';
}

// "Visible to the naked eye" and "sexually mature" are about stars and frogs.
const SCIENCE = /\bnaked[\s-](?:eyes?|mole)\b|\bsexual(?:ly)?[\s-](?:dimorph|matur|reproduc|select)\w*|\b(?:both|either|the)\s+sex(?:es)?\b|\bsex\s+(?:cells?|ratios?)\b/gi;
// Seen and turned down: a glass of beer beside the food.
const NOT_THESE = new Set(['RedDot_Burger.jpg', 'Pizza-3007395.jpg']);
/** Whether the text of an article may be shown. */
const textFits = ({ title, description = '', text = '' }) => !NEVER.test(`${title} ${description} ${text}`.replace(HARMLESS, 'x').replace(SCIENCE, ' '));

/**
 * Whether the picture of an article may be shown.
 * @param {{title, description, text, categories: string[], file}} article
 */
async function photoFits(article) {
  const { title, description = '', categories = [], file = '' } = article;
  if (!file || NOT_THESE.has(file.replace(/ /g, '_')) || !textFits(article) || /\((?!animal|bird|fish|fruit|plant|food|planet|city|country|building|instrument)[^)]*\)/i.test(title)) return false;
  if ([title, description, ...categories, file].some((words) => NEVER.test(plain(words)) || NOT_NAMED.test(plain(words)))) return false;
  if ([title, description, file].some((words) => NOT_IN_NAME.test(plain(words)))) return false;
  const fits = await topicFits(title);
  return fits === 'fine' || (fits === 'unknown' && FINE_KINDS.test(plain(description)));
}

module.exports = { topicFits, textFits, photoFits, sameThing };
