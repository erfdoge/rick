// The Emperor's Seven Days: the cast, shared by all seven episodes. House style: white round heads, faces that act,
// costumes with real detail (cfg.style 'detailed', kit/figure.js).
const D = { style: 'detailed' };
const INK = '#1d1b22';

/** YOU: an ordinary person. YOU_CROWNED from the moment the crown lands. */
export const YOU = { ...D, id: 'you', hair: 'short', hairColor: '#2b211c', outfit: 'hoodie', body: '#2a8f8c', legs: '#34507a', shoes: '#efefef', turn: 0.25 };
export const YOU_CROWNED = { ...YOU, id: 'you-crowned', hat: 'crown' };

/** The seven Seat Holders, in day order. Snake eyes glow at all times. */
export const SEAT_HOLDERS = [
  { ...D, id: 'politician', seat: 'flag', hair: 'slick', eyes: 'snake', outfit: 'suit', body: '#1f2f5c', shirt: '#f3efe6', tie: '#c8102e', legs: '#18244a', shoes: '#151518', extras: ['sash', 'pocketSquare'], sash: ['#c8102e', '#f6f6f6', '#1f3a93'], turn: 0.2 },
  { ...D, id: 'banker', seat: 'coin', hair: 'none', eyes: 'snake', outfit: 'suit', body: '#3a3a42', pattern: ['pinstripe'], tie: '#d4a72c', legs: '#2c2c33', shoes: '#151518', hat: 'tophat', hatColor: '#17171b', hatBand: '#d4a72c', beard: 'walrus', extras: ['pocketSquare'], pocket: '#d4a72c', turn: -0.2 },
  { ...D, id: 'medicine', seat: 'pill', hair: 'bun', eyes: 'snake', outfit: 'coat', body: '#f4f6f8', shirt: '#cfe8f3', tie: '#1f8a8a', legs: '#3b4552', extras: ['stethoscope', 'pens'], glasses: 'square', turn: 0.2 },
  { ...D, id: 'food', seat: 'wheat', hair: 'none', eyes: 'snake', outfit: 'suit', body: '#b8902e', tie: '#6b4a12', legs: '#7a5e1e', hat: 'straw', hatColor: '#e3c27a', hatBand: '#6b4a12', beard: 'handlebar', turn: -0.2 },
  { ...D, id: 'energy', seat: 'flame', hair: 'slick', eyes: 'snake', outfit: 'suit', body: '#1d1b22', shirt: '#2a2830', tie: '#ff6a1a', legs: '#151418', extras: ['pocketSquare'], pocket: '#ff6a1a', turn: 0.2 },
  { ...D, id: 'technology', seat: 'phone', hair: 'curly', eyes: 'snake', outfit: 'turtleneck', body: '#141417', legs: '#2a2d36', shoes: '#e8e8e8', glasses: 'round', turn: -0.2 },
  { ...D, id: 'war', seat: 'tank', hair: 'none', eyes: 'snake', outfit: 'uniform', body: '#4f5a34', legs: '#434c2c', extras: ['medals'], hat: 'peaked', hatColor: '#4f5a34', beard: 'mustache', turn: 0.2 },
];
export const [POLITICIAN, BANKER, MEDICINE, FOOD, ENERGY, TECHNOLOGY, WAR] = SEAT_HOLDERS;
export const POLITICIAN_2 = { ...POLITICIAN, id: 'politician-2', beard: 'mustache' };

/** The experts of Scene 5 (each with a prop in hand in the scene). */
export const EXPERTS = {
  doctor: { ...D, id: 'doctor', hair: 'short', outfit: 'coat', body: '#f4f6f8', shirt: '#bfe3f0', tie: '#2b6cb0', legs: '#2e3a4a', extras: ['stethoscope'] },
  farmer: { ...D, id: 'farmer', hair: 'none', outfit: 'overalls', body: '#b23a2e', shirt: '#b23a2e', pattern: ['plaid'], bib: '#3b5f9e', legs: '#3b5f9e', hat: 'straw', hatColor: '#e8c77e', beard: 'stubble' },
  engineer: { ...D, id: 'engineer', hair: 'ponytail', outfit: 'shirt', body: '#e07b28', legs: '#2f3a48', hat: 'hardhat', hatColor: '#f2c230', extras: ['lanyard'] },
  teacher: { ...D, id: 'teacher', hair: 'curly', outfit: 'sweater', body: '#7b4a8e', legs: '#2e2a3a', glasses: 'round' },
  economist: { ...D, id: 'economist', hair: 'bald', hairColor: '#7a6a5a', outfit: 'suit', body: '#5a6470', tie: '#2b6cb0', legs: '#3a4250', glasses: 'square', beard: 'beard', beardColor: '#8a7f76', age: 'old' },
  hydrologist: { ...D, id: 'hydrologist', hair: 'braid', outfit: 'shirt', body: '#3c8d7a', legs: '#3a4a40', extras: ['badge'] },
  peacekeeper: { ...D, id: 'peacekeeper', hair: 'none', outfit: 'uniform', body: '#5d6b4a', legs: '#4a563c', hat: 'helmet', hatColor: '#4b8fd6', hatText: '' },
  elder: { ...D, id: 'elder', hair: 'long', hairColor: '#d9d6cf', age: 'old', outfit: 'shawl', body: '#6b4a33', shawl: '#8c2f2a', shawlBands: ['#e8c35a', '#1f5f6b', '#f2ead8'], legs: '#4a3526' },
};

/** The downstream child (scale the card ~0.68). */
export const CHILD = { ...D, id: 'child', hair: 'bun', outfit: 'raincoat', body: '#f2c230', legs: '#3b5f9e', shoes: '#c8102e', turn: 0.3 };

/** Townspeople: varied looks for crowds, circles and councils. */
export function townsfolk(n = 16) {
  const bodies = ['#c8553d', '#2f7f6f', '#e0a43a', '#4a6fa5', '#8c5a9e', '#5a8f3e', '#d07a9a', '#3d4f7a', '#b8813a', '#2a8f8c', '#9e3d3d', '#6a7d8a'];
  const legs = ['#2e3a4a', '#3b5f9e', '#4a3a2e', '#2a2a2e', '#5a4a3a'];
  const outfits = ['shirt', 'sweater', 'hoodie', 'dress', 'shirt', 'coat', 'overalls', 'sweater'];
  const hairs = ['short', 'curly', 'bun', 'ponytail', 'long', 'bald', 'slick', 'braid', 'buzz', 'none'];
  const hats = [null, null, null, 'cap', null, 'straw', null, null, 'cap', null];
  return Array.from({ length: n }, (_, k) => ({ ...D, id: `town-${k}`, outfit: outfits[k % outfits.length], body: bodies[(k * 5) % bodies.length], legs: legs[(k * 3) % legs.length],
    hair: hairs[(k * 7) % hairs.length], hat: hats[(k * 3) % hats.length], hatColor: bodies[(k * 7 + 2) % bodies.length], beard: k % 6 === 2 ? 'mustache' : k % 9 === 4 ? 'beard' : undefined, glasses: k % 5 === 3 ? 'round' : undefined,
    pattern: k % 4 === 1 ? ['stripes'] : k % 7 === 5 ? ['plaid'] : undefined, age: k % 8 === 6 ? 'old' : undefined, turn: ((k % 5) - 2) * 0.15 }));
}
export { INK };
