// Builds src/photo-words.json.gz: the everyday things whose photo is safe to show to a class.
// Usage: node tools/photo-words.mjs <WordNet 3.1 dict folder>
// A word is in it only if its usual meaning is an animal, a plant, food, a place, weather or an everyday object.
// Everything else that WordNet knows (people, monsters, bodies, fights, feelings) is not, and gets no photo.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const NAMES = 'adj.all adj.pert adv.all noun.Tops noun.act noun.animal noun.artifact noun.attribute noun.body noun.cognition noun.communication noun.event noun.feeling noun.food noun.group noun.location noun.motive noun.object noun.person noun.phenomenon noun.plant noun.possession noun.process noun.quantity noun.relation noun.shape noun.state noun.substance noun.time'.split(' ');
const FINE = new Set(['noun.animal', 'noun.artifact', 'noun.food', 'noun.location', 'noun.object', 'noun.phenomenon', 'noun.plant', 'noun.substance']);
// Everything under these meanings is left out. Each is a word and the start of its explanation.
const NEVER = [
  ['weapon', 'any instrument'], ['weaponry', ''], ['ammunition', ''], ['explosive', ''], ['explosive_device', ''], ['military_vehicle', ''], ['warship', ''], ['warplane', ''], ['fortification', 'defensive structure'], ['trap', 'a device'],
  ['undergarment', ''], ['swimsuit', ''], ['nightwear', ''], ['lingerie', ''], ['negligee', ''], ['corset', ''], ['fetish', ''], ['contraceptive', ''], ['sex_toy', ''], ['strip', 'artifact'],
  ['drug', 'a substance'], ['drug_of_abuse', ''], ['tobacco', ''], ['smoking', ''], ['pipe', 'a tube with a small bowl'], ['cigarette', ''], ['cigar', ''], ['alcohol', 'a liquor'], ['alcohol', 'any of a series'], ['poison', 'any substance'], ['mixed_drink', ''], ['barroom', ''], ['cabaret', ''], ['house_of_prostitution', ''], ['gambling_house', ''], ['bar', 'a room or establishment'],
  ['instrument_of_execution', ''], ['instrument_of_torture', ''], ['instrument_of_punishment', ''], ['coffin', ''], ['burial_chamber', ''], ['grave', 'a place for the burial'], ['memorial', 'a structure'], ['prison', 'a correctional'], ['prison_camp', ''], ['correctional_institution', ''], ['slaughterhouse', ''], ['morgue', ''], ['burial_garment', ''], ['restraint', 'a device'], ['shackle', ''], ['cross', 'a wooden structure'],
  ['art', 'the products'], ['artwork', ''], ['representation', 'a creation'], ['sculpture', 'a three-dimensional'], ['photograph', ''], ['toilet', ''], ['medical_instrument', ''], ['surgical_instrument', ''], ['prosthesis', ''], ['body_waste', ''], ['body_substance', ''], ['excretion', ''], ['bodily_property', ''], ['parasite', ''], ['dead_body', ''], ['imaginary_place', ''], ['hell', ''], ['underworld', ''], ['battlefield', ''], ['edge_tool', ''], ['ax', ''], ['guillotine', ''], ['gallows', ''],
];
const EXTRA = 'taco burrito pyramid school rainforest forest park library museum playground zoo aquarium farm village orchestra family classroom moon cloud rain snow television book textbook dictionary newspaper map globe earthworm desert island soccer basketball tennis baseball volleyball badminton swimming skiing chess skateboarding cycling pig cow hen bull ram donkey lion tiger wolf castle whale church mosque rose robot smartphone submarine helicopter chair table ball football kite gold diamond fossil grass jeans pajamas backpack lighthouse candy camera hospital umbrella horse egg fish mushroom mars nest snake spider bee jellyfish cobra mosquito apple grape potato rice honey coffee tea lemon scorpion soil seed fire galaxy scissors milk bread water sugar tornado'.split(' ').concat(['eiffel tower', 'tower', 'traffic light', 'traffic lights', 'horse racing', 'taj mahal', 'colosseum', 'statue of liberty', 'coral reef', 'association football', 'golden gate bridge', 'ice cream', 'teddy bear', 'game controller', 'gamepad']);
const ODD = 'lipstick rosary magic_mushroom side_of_beef cider shower shower_bath bath bathroom bathing sauna spa hot_tub jacuzzi tights leotard hosiery nylons skirt miniskirt minidress slip nightgown nightdress pyjama massage locker_room changing_room dressing_room stethoscope human female male butt buttocks cheat shoot wallop choke crush giant royal cock ass pussy bitch prick dick beaver tit tits booby boobs snatch bush joint weed pot crack dope hooker stripper thong whip noose stake rack paddle rubber condom diaphragm corpse carcass carrion maggot leech tapeworm louse bedbug bed_wetter urinal bidet bathhouse sauna brothel harem morgue abattoir gore bloodstain bandage scab abscess wart sewer cesspool tomb crypt catacomb cemetery graveyard ghetto slum skid_row bomb_site ground_zero death_row auschwitz dachau buchenwald treblinka gulag guantanamo hell purgatory inferno gomorrah sodom playboy vibrator dildo hashish marijuana cannabis hemp opium_poppy poppy coca cocaine heroin cat_and_nine_tails cat-o-nine-tails bra brassiere panties underpants briefs boxers bikini g-string garter stocking pantyhose bustier bodice nude'.split(' ');

const [folder] = process.argv.slice(2);
const read = (name) => readFileSync(`${folder}/${name}`, 'latin1').split('\n').filter((line) => line && line[0] !== ' ');
const meanings = new Map();
for (const line of read('data.noun')) {
  const [data, gloss] = line.split(' | '), parts = data.split(' ');
  const count = parseInt(parts[3], 16), words = Array.from({ length: count }, (_, i) => parts[4 + i * 2].toLowerCase());
  const pointers = [];
  for (let at = 5 + count * 2, left = Number(parts[4 + count * 2]); left--; at += 4) if (/^@i?$/.test(parts[at])) pointers.push(parts[at + 1]);
  meanings.set(parts[0], { kind: NAMES[Number(parts[1])], words, over: pointers, gloss: gloss.trim() });
}
const index = new Map(read('index.noun').map((line) => { const parts = line.trim().split(/\s+/); return [parts[0], parts.slice(-Number(parts[2]))]; }));
const never = new Set(NEVER.flatMap(([word, start]) => (index.get(word) ?? []).filter((id) => meanings.get(id).gloss.startsWith(start))));
const seen = new Map();
const isNever = (id) => {
  if (never.has(id)) return true;
  if (!seen.has(id)) { seen.set(id, false); seen.set(id, meanings.get(id).over.some(isNever)); }
  return seen.get(id);
};
const RUDE = /\b(?:obscene|vulgar|slang|offensive|slur|sexual|genital|erotic|prostitut\w*|lewd|corpses?|torture\w*|execut(?:ed|ion)\w*|marijuana|narcotic|tattoo|womb|uterus|f(?:o)?etus|embryo\w*|viscera|entrails|internal organs|slaughter\w*|surg(?:ery|ical|eon)|syringe|catheter|bladder|virus|viral|disease|infect\w*|poison\w*|toxic|venom|weapons?|bombs?|nuclear|(?:explosive )?mines?|military|enemy|enemies|troops|soldiers?|prisoners?|criminals?|slaves?|alcohol\w*|liquor|wine|beer|ale|rum|brandy|whiskey|gin|vodka|intoxicat\w*|hallucinogen\w*|drugs?|smok(?:e|ing)|burial|funeral|dead|death|killed|blood|nude|naked|loins|breasts?|occult|spirits?|supernatural|lewd|bosom|skull|genocide|jews)\b/i;
const { words: known, common } = JSON.parse(gunzipSync(readFileSync(new URL('../src/models/words.json.gz', import.meta.url))));
const odd = new Set(ODD), fine = [], unfit = [];
for (const [word, ids] of index) {
  const plain = word.replace(/_/g, ' ');
  if (!/^[a-z][a-z '-]+$/.test(plain)) continue;
  const all = ids.map((id) => ({ ...meanings.get(id), id }));
  const good = EXTRA.includes(plain) || (!odd.has(word) && FINE.has(all[0].kind) && !all.slice(0, 3).some(({ id }) => isNever(id)) && !all.slice(0, 2).some(({ gloss }) => RUDE.test(gloss)) && !RUDE.test(plain));
  if (good) fine.push(plain); else unfit.push(plain);
}
// A name of several words is kept only if it is a food, an animal, a plant, a place, or ends in a thing that is safe itself.
const alone = new Set(fine.filter((word) => !word.includes(' ') && (common[word] ?? 0) > 0));
const keep = [...new Set([...fine, ...EXTRA])].filter((word) => EXTRA.includes(word) || (word.includes(' ') && alone.has(word.split(' ').at(-1))) || (common[word] ?? 0) > 0 || /^noun\.(?:animal|food|plant|location)$/.test(meanings.get(index.get(word.replace(/ /g, '_'))?.[0])?.kind));
writeFileSync(new URL('../src/photo-words.json.gz', import.meta.url), gzipSync(JSON.stringify({ fine: keep.sort(), unfit: unfit.sort() }), { level: 9 }));
console.log(keep.length, 'safe,', unfit.length, 'known but not shown', Object.keys(known).length);
