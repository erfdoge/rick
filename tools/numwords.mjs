// Numbers as a narrator says them: "300,000" -> three hundred thousand, "1969" -> nineteen sixty nine, "21st" -> twenty
// first, "2.5" -> two point five, "50%" -> fifty percent, "$40" -> forty dollars. Used to compare a script with what the
// voice said and to align the voice word by word.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];
const ORD = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };

export function intWords(n) {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? intWords(n % 100) : [])];
  for (const [v, name] of SCALES) if (n >= v) return [...intWords(Math.floor(n / v)), name, ...(n % v ? intWords(n % v) : [])];
  return [String(n)];
}
function yearWords(n) {
  if (n >= 2000 && n < 2010) return intWords(n);
  const hi = Math.floor(n / 100), lo = n % 100;
  return [...intWords(hi), ...(lo === 0 ? ['hundred'] : lo < 10 ? ['oh', ONES[lo]] : intWords(lo))];
}
function ordinal(words) {
  const last = words[words.length - 1];
  const o = ORD[last] || (last.endsWith('y') ? last.slice(0, -1) + 'ieth' : last + 'th');
  return [...words.slice(0, -1), o];
}

/** Spoken words for one numeric token (already stripped of surrounding punctuation), or null if it is not a number. */
export function numberWords(tok) {
  let t = tok.toLowerCase();
  let pre = [], post = [];
  if (t.startsWith('$')) { t = t.slice(1); post.push('dollars'); }
  if (t.endsWith('%')) { t = t.slice(0, -1); post.push('percent'); }
  const ordm = t.match(/^(\d[\d,]*)(st|nd|rd|th)$/);
  if (ordm) return ordinal(intWords(parseInt(ordm[1].replace(/,/g, ''), 10)));
  const sm = t.match(/^(\d[\d,]*)s$/);                      // 1960s, 90s
  if (sm) { const w = numberWords(sm[1]); if (!w) return null; const last = w[w.length - 1]; return [...w.slice(0, -1), last.endsWith('y') ? last.slice(0, -1) + 'ies' : last + 's']; }
  const km = t.match(/^(\d+(?:\.\d+)?)(k|m|bn)$/);
  if (km) { const w = numberWords(km[1]); return w && [...w, { k: 'thousand', m: 'million', bn: 'billion' }[km[2]]]; }
  if (!/^\d[\d,]*(\.\d+)?$/.test(t)) return null;
  const [ip, fp] = t.split('.');
  const digits = ip.replace(/,/g, '');
  if (digits.length > 15) return null;
  const n = parseInt(digits, 10);
  let words = !ip.includes(',') && digits.length === 4 && n >= 1100 && n < 2100 && !fp ? yearWords(n) : intWords(n);
  if (fp) words = [...words, 'point', ...fp.split('').map((d) => ONES[+d])];
  return [...pre, ...words, ...post];
}
