// Every colour in the 3D cutout look, as tokens. Values come from STYLE_SPEC.md; the few marked
// "kit choice" are not in the spec and are the simplest pick (listed in the build report).

export const PALETTE = {
  // §3 sky, clouds, haze
  skyZenith: '#0336c4',     // part 3: deeper, toward the Blender sky top #0837cf
  skyHorizon: '#4f8fe6',
  cloud: '#ffffff',
  cloudUnder: '#c9d6f2',
  haze: '#9cc3f0',

  // §3 ground (desert day): warm peach (gate 1 fix, 27 Nov)
  sand: '#f2b48a',
  sandShade: '#d98d63',
  // part 3: the coast site (kit/site.js)
  plaza: '#c7a793',
  siteSand: '#e8a868',
  sea: '#1d56d0',
  seaDeep: '#0a2a8a',

  // §3 lights
  sun: '#fff0d2',
  hemiSky: '#9cc0ff',
  hemiGround: '#8f4a33',

  // §3 interior (test room)
  roomHue: '#ff4fa3',
  roomDark: '#7a1150',
  lampPool: '#ffc27a',
  roomWainscot: '#b8186a',   // fix round: deep pink boards under the chair rail
  roomFloor: '#d98a4e',      // fix round: honey wood floor (was a pink-magenta mix)
  roomTeal: '#14a89e',       // fix round: the room's contrast colour (sofa, rug)

  // fix round: night is saturated cobalt, not grey (bible §5); warm only in the lamp pool
  nightZenith: '#061a6b',
  nightHorizon: '#2f55c8',
  nightHaze: '#22409e',
  moon: '#a9c2ff',
  nightHemiSky: '#3a5ee0',
  nightHemiGround: '#1c1440',
  // fix round 4: sunset is violet over hot pink with a low warm sun from the front (reference: the purple-pink highway dusk)
  sunsetZenith: '#4b36c9',
  sunsetHorizon: '#ff8fae',
  sunsetHaze: '#f49a9e',
  sunsetSun: '#ffe2dc',
  sunsetHemiSky: '#c9a2ff',
  sunsetHemiGround: '#b8706a',
  thief: '#2b2b3a',
  sheriffTan: '#d8a24a',

  // §3 stylised glass
  glass: '#7fd3ff',
  glassOpacity: 0.55,

  // §4 characters
  head: '#fbfbf7',
  ink: '#1a1a1f',

  // kit choices (not in the spec): one strong hue per object, no beige/grey/olive as a main colour
  truckRed: '#e3262b',
  chromeTop: '#e9f3ff',
  chromeMid: '#6aa6ee',
  chromeLow: '#b0603a',
  tire: '#2a2a33',
  cheek: '#ff7f9e',
  tongue: '#ff5a6e',
  crackGlow: '#ff2a1a',
  soot: '#2b2530',
  smoke: '#eef0f6',
  impactStar: '#ffd23f',
  impactInner: '#ff6a1a',
  shack: '#3fb0e0',
  shackRoof: '#e3262b',
  tower: '#f2f2ee',
  towerTank: '#ff7a2f',
  fence: '#ffffff',
  crate: '#ffb02e',
  barrel: '#2f8f4e',
  cactus: '#2fb84f',
  pole: '#8a4a2a',
  rock: '#d0683a',
  grassDry: '#e8b13a',
  plank: '#a8502c',
  concrete: '#f0e6dc',
  sign: '#ffd23f',
  // character outfits
  outfitTeal: '#16b3a8',
  outfitPurple: '#7b3fe4',
  outfitOrange: '#ff8a1e',
  hatYellow: '#ffd23f',
  hatRed: '#e3262b',
  hair: '#1a1a1f',
  shirt: '#ffffff',
  tieRed: '#e3262b',
  tieYellow: '#ffd23f',
};

/** Mix two hex colours (0 = a, 1 = b) and return a hex string. */
export function mixHex(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) + (ch(pb, s) - ch(pa, s)) * k);
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`;
}
