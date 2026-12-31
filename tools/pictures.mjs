// Builds src/renderer/pictures.mjs: small pictures (emoji) for everyday words. Usage: node tools/pictures.mjs <emojibase-data>/en/data.json
// Windows 10 draws an empty box for pictures made after emoji version 12, so only older ones are used.
import { readFileSync, writeFileSync } from 'node:fs';

const NEWEST = 12;
const data = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const all = data.filter(({ group, version }) => group !== undefined && group !== 2 && group !== 9 && version <= NEWEST); // no skin tones or flags
const UNFIT = /\b(?:beer|wine|cocktail|champagne|sake|tumbler|cigarette|gun|pistol|bomb|middle finger|kiss|bikini|briefs|syringe|poo|vomit|underage|drunk|bra|eggplant|peach|casino|slot machine|coffin|urn|knife|dagger|love hotel|clinking glasses|skull|pregnant|zombie|vampire|drooling|smirking|axe|razor|biohazard|oncoming fist|chains|ogre|goblin)\b/i;
// Star signs, and names that mean something else in a lesson ("customs", "pick", "neutral").
const MISLEADING = new Set('aquarius aries cancer capricorn gemini leo libra ophiuchus pisces sagittarius scorpio taurus virgo confounded copyright customs flushed joker mage mate neutral pick registered cocoon body tail'.split(' '));
// The class sees these, so nothing frightening, bloody or for adults.
// A picture means exactly the word, or there is none: a bed beside "cocoon" or an elephant beside "big" would teach something wrong.
const OWN = {
  cup: '☕', minute: '⏰', hour: '⏰', flood: '🌊', bath: '🛁', street: '🛣️', 'space station': '🛰️',
  water: '💧', rain: '🌧️', cloud: '☁️', snow: '❄️', ice: '🧊', wind: '💨', storm: '⛈️', river: '🏞️', lake: '🏞️', pond: '🏞️', habitat: '🌳', sea: '🌊', ocean: '🌊', wave: '🌊', beach: '🏖️', island: '🏝️', desert: '🏜️', forest: '🌲', jungle: '🌴', tree: '🌳', leaf: '🍃', leaves: '🍃', plant: '🌿', seed: '🌱', grow: '🌱', flower: '🌸', grass: '🌿', field: '🌾', farm: '🚜', farmer: '👩‍🌾',
  sun: '☀️', sunlight: '☀️', light: '💡', moon: '🌙', star: '⭐', sky: '🌤️', space: '🌌', earth: '🌍', world: '🌍', planet: '🪐', heat: '🔥', hot: '🔥', fire: '🔥', cold: '🥶', warm: '☀️', mountain: '⛰️', rock: '⛰️', lava: '🌋', magma: '🌋', air: '💨', oxygen: '💨', gas: '💨', steam: '♨️', energy: '⚡', electricity: '⚡', battery: '🔋', magnet: '🧲',
  food: '🍽️', dinner: '🍽️', lunch: '🍽️', breakfast: '🍳', restaurant: '🍽️', dish: '🍽️', parent: '👪', eat: '🍽️', meal: '🍽️', hungry: '🍽️', drink: '🥤', sugar: '🍬', salt: '🧂', meat: '🍖', fruit: '🍎', vegetable: '🥦', bread: '🍞', dough: '🥣', flour: '🌾', oven: '♨️', cook: '🍳', kitchen: '🍳', milk: '🥛', tea: '🍵', rice: '🍚', silk: '🧵', wool: '🧶', spice: '🌶️',
  person: '🧍', people: '👥', family: '👪', friend: '🧑‍🤝‍🧑', baby: '👶', child: '🧒', children: '🧒', student: '👩‍🎓', teacher: '👩‍🏫', scientist: '👨‍🔬', doctor: '👩‍⚕️', king: '🤴', queen: '👸', soldier: '💂', sailor: '⛵', pilot: '👨‍✈️', police: '👮', worker: '👷', artist: '👨‍🎨', writer: '✍️', heart: '❤️', brain: '🧠', bone: '🦴', muscle: '💪', hand: '✋', foot: '🦶', leg: '🦵', eye: '👁️', ear: '👂', nose: '👃', 
  animal: '🐾', pet: '🐕', enemy: '🦅', predator: '🦅', dog: '🐕', cat: '🐈', bird: '🐦', fish: '🐟', insect: '🐞', bee: '🐝', hive: '🍯', nest: '🐣', egg: '🥚', wing: '🐦', cow: '🐄', pig: '🐖', horse: '🐎', sheep: '🐑', chicken: '🐔', lion: '🦁', tiger: '🐅', elephant: '🐘', monkey: '🐒', bear: '🐻', whale: '🐋', shark: '🦈', dinosaur: '🦕', butterfly: '🦋', caterpillar: '🐛', 
  house: '🏠', home: '🏠', school: '🏫', city: '🏙️', town: '🏘️', village: '🏘️', building: '🏢', factory: '🏭', hospital: '🏥', shop: '🏪', store: '🏪', market: '🛒', bank: '🏦', museum: '🏛️', castle: '🏰', bridge: '🌉', road: '🛣️', car: '🚗', bus: '🚌', train: '🚆', plane: '✈️', ship: '🚢', boat: '⛵', bicycle: '🚲', travel: '🧳', trip: '🧳', map: '🗺️', compass: '🧭',
  money: '💰', cost: '💰', price: '🏷️', cheap: '🏷️', expensive: '💰', buy: '🛒', sell: '🏷️', trade: '🤝', job: '💼', work: '🛠️', time: '⏰', clock: '🕐', day: '🌞', night: '🌙', morning: '🌅', evening: '🌆', year: '📅', month: '📅', week: '📅', summer: '☀️', winter: '⛄', spring: '🌷', autumn: '🍂', fall: '🍂',
  book: '📖', story: '📖', letter: '✉️', paper: '📄', computer: '💻', phone: '📱', internet: '🌐', robot: '🤖', camera: '📷', television: '📺', music: '🎵', song: '🎵', game: '🎮', sport: '⚽', ball: '⚽', swim: '🏊', run: '🏃', walk: '🚶', jump: '🤸', sleep: '😴', fly: '🕊️', read: '📖', write: '✏️', speak: '💬', listen: '👂', think: '💭', idea: '💡', question: '❓', problem: '⚠️', danger: '⚠️', dangerous: '⚠️', safe: '🛡️', protect: '🛡️', solution: '✅', rule: '📏', law: '⚖️', peace: '☮️', win: '🏆', lose: '😞',
  happy: '😊', sad: '😢', angry: '😠', afraid: '😨', scared: '😨', tired: '😴', sick: '🤒', healthy: '💪', strong: '💪', fast: '💨', slow: '🐢', dark: '🌑', loud: '📢', quiet: '🤫', die: '🥀', dead: '🥀', born: '🐣', hatch: '🐣', love: '❤️', recycle: '♻️', rubbish: '🗑️', trash: '🗑️', waste: '🗑️', plastic: '🧴', pollution: '🏭', smoke: '🌫️', climate: '🌡️', temperature: '🌡️', glass: '🥛', metal: '🔩', wood: '🌲', gold: '🥇', clothes: '👕', shoe: '👟', hat: '👒', bag: '👜', gift: '🎁', worm: '🐛', feather: '🐦', coin: '💰', hut: '🏠', firefighter: '👩‍🚒', astronaut: '👨‍🚀', singer: '👩‍🎤', judge: '👩‍⚖️', mechanic: '👨‍🔧', party: '🎉', holiday: '🏖️',
};
const words = new Map(Object.entries(OWN));
const put = (word, picture) => { if (/^[a-z]{3,}(?: [a-z]+)?$/.test(word) && !words.has(word) && !MISLEADING.has(word)) words.set(word, picture); };
for (const { label, emoji } of all.filter(({ label, tags = [] }) => !UNFIT.test([label, ...tags].join(' ')))) put(label.toLowerCase().replace(/\s+face$/, ''), emoji);
const plain = (picture) => picture.replace(/\ufe0f/g, '');
const versions = new Map(data.map(({ emoji, version }) => [plain(emoji), version]));
const missing = [...words].filter(([, picture]) => !(versions.get(plain(picture)) <= NEWEST));
if (missing.length) throw new Error(`Windows 10 can't draw: ${missing.map((pair) => pair.join(' ')).join(', ')}`);
writeFileSync('src/renderer/pictures.mjs', `// Small pictures for everyday words, made by tools/pictures.mjs from Emojibase (MIT licence).\nexport const PICTURES = ${JSON.stringify(Object.fromEntries([...words].sort(([a], [b]) => (a < b ? -1 : 1))))};\n`);
console.log(words.size, 'words');
