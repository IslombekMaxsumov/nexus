const U = (() => {
  const cache = new Map();
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function rgbOf(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function toHex(r, g, b) {
    return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
  }

  function shade(hex, amt) {
    const key = hex + amt;
    let v = cache.get(key);
    if (v) return v;
    const [r, g, b] = rgbOf(hex);
    const t = amt < 0 ? 0 : 255;
    const p = Math.abs(amt);
    v = toHex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
    cache.set(key, v);
    return v;
  }

  function mix(a, b, t) {
    const A = rgbOf(a), B = rgbOf(b);
    return toHex(lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t));
  }

  function rgba(hex, a) {
    const [r, g, b] = rgbOf(hex);
    return `rgba(${r},${g},${b},${a})`;
  }

  function hash(x, y, s = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function noise(x, y, s) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi, s), b = hash(xi + 1, yi, s);
    const c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }

  function fbm(x, y, s) {
    return noise(x, y, s) * 0.55 + noise(x * 2.1, y * 2.1, s + 17) * 0.3 + noise(x * 4.3, y * 4.3, s + 31) * 0.15;
  }

  function money(n) {
    const v = Math.round(n);
    return (v < 0 ? '−$' : '$') + num(Math.abs(v));
  }

  function num(n) {
    const v = Math.round(n).toLocaleString('en-US');
    return typeof I18N !== 'undefined' && I18N.lang !== 'en' ? v.replace(/,/g, ' ') : v;
  }

  function signed(n, d = 0) {
    const v = Number(n.toFixed(d));
    return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  }

  function pick(arr, r) {
    return arr[Math.floor(r * arr.length * 997) % arr.length];
  }

  return { clamp, lerp, shade, mix, rgba, hash, noise, fbm, money, num, signed, pick };
})();

const ICON_PATHS = {
  select: '<path d="M6 3.5l12 7.2-5.3 1.4L10 17.5z"/><path d="M12.8 12.2l4 5.3"/>',
  road: '<path d="M8.5 3L5 21M15.5 3L19 21M12 4v2.6M12 10.2v3M12 17v3"/>',
  residential: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.4V20h12V9.4"/><path d="M10 20v-5.2h4V20"/>',
  commercial: '<path d="M4 9.5L6 4h12l2 5.5"/><path d="M4 9.5c0 1.5 1.2 2.6 2.7 2.6s2.6-1.1 2.6-2.6c0 1.5 1.2 2.6 2.7 2.6s2.7-1.1 2.7-2.6c0 1.5 1.1 2.6 2.6 2.6S20 11 20 9.5"/><path d="M5.5 12v8h13v-8M10 20v-4.5h4V20"/>',
  park: '<path d="M12 21v-5.5"/><path d="M12 15.5c-3.6 0-6-2.3-6-5.2C6 7 8.6 3.5 12 3.5S18 7 18 10.3c0 2.9-2.4 5.2-6 5.2z"/><path d="M9 21h6"/>',
  coal: '<path d="M3.5 20.5V11l5 3v-3l5 3V5.5h3V3h3v17.5z"/><path d="M2.5 20.5h19"/>',
  solar: '<path d="M4 15.5L6.5 6h11l2.5 9.5z"/><path d="M10 6l-.8 9.5M14 6l.8 9.5M5.3 10.8h13.4"/><path d="M12 15.5V20M8.5 20h7"/>',
  pump: '<path d="M12 3.5S6.5 9.4 6.5 13.6a5.5 5.5 0 0011 0C17.5 9.4 12 3.5 12 3.5z"/><path d="M9.6 14.5a2.6 2.6 0 002.4 2.4"/>',
  tower: '<path d="M6.5 4h11v7h-11z"/><path d="M8 11l-2 9.5M16 11l2 9.5M9.4 15.5h5.2M12 11v9.5"/>',
  bulldoze: '<path d="M4 7h16M9.5 7V4.5h5V7"/><path d="M6.2 7l1 13h9.6l1-13"/><path d="M10.2 11v5.5M13.8 11v5.5"/>',
  money: '<rect x="2.8" y="6.5" width="18.4" height="11" rx="1.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 10v4M18 10v4"/>',
  population: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-6.2 6-6.2s6 2.8 6 6.2"/><path d="M15.5 4.9a3.2 3.2 0 010 6.2M21 20c0-3-1.9-5.5-4.6-6.1"/>',
  power: '<path d="M13.2 2.5L4.8 13.6h6.4l-1 7.9 8.4-11.2h-6.4z"/>',
  water: '<path d="M12 3.5S6.5 9.4 6.5 13.6a5.5 5.5 0 0011 0C17.5 9.4 12 3.5 12 3.5z"/>',
  happiness: '<circle cx="12" cy="12" r="8.6"/><path d="M8.6 14.2c.9 1.4 2.1 2.1 3.4 2.1s2.5-.7 3.4-2.1"/><path d="M9.2 9.6h.01M14.8 9.6h.01" stroke-width="2.4"/>',
  employment: '<rect x="3" y="7.5" width="18" height="12" rx="1.2"/><path d="M8.5 7.5V5h7v2.5M3 12.5h18M11 12.5v2h2v-2"/>',
  play: '<path class="f" d="M7.5 4.8v14.4L19 12z"/>',
  pause: '<path class="f" d="M7 4.8h3.6v14.4H7zM13.4 4.8H17v14.4h-3.6z"/>',
  advance: '<path d="M5 5.5l8 6.5-8 6.5z"/><path d="M17.5 5.5v13"/>',
  save: '<path d="M5 3.5h11l3.5 3.5v13.5H5z"/><path d="M8 3.5v5h7.5v-5M8 20.5v-6.5h8v6.5"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 102.2-5.3"/><path d="M4.5 4v4.5H9"/>',
  alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4v.01"/>',
  check: '<path d="M5 12.5l4.3 4.3L19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.5M12 7.8v.01"/>',
  present: '<rect x="3" y="4.5" width="18" height="12" rx="1.2"/><path d="M12 16.5v3.5M8 20h8M7 13l3-3 2.5 2 4-4.5"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 107.5-7.5H9"/><path d="M11.5 1.8L8.7 4.5l2.8 2.7"/>',
  summary: '<path d="M5 3.5h10l4 4v13H5z"/><path d="M8.5 12h7M8.5 15.5h7M8.5 8.5h3"/>',
  exit: '<path d="M14 4.5h5.5v15H14"/><path d="M10 8l-4 4 4 4M6 12h9.5"/>',
  globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2M12 3.4c2.4 2.4 3.6 5.2 3.6 8.6s-1.2 6.2-3.6 8.6c-2.4-2.4-3.6-5.2-3.6-8.6S9.6 5.8 12 3.4z"/>',
  trend: '<path d="M3.5 17l5.5-5.5 4 4 7.5-8"/><path d="M15 7.5h5.5V13"/>',
  help: '<circle cx="12" cy="12" r="8.6"/><path d="M9.6 9.6a2.5 2.5 0 014.8.9c0 1.7-2.4 2.1-2.4 3.7M12 16.9v.01"/>',
  speed: '<path d="M3.5 6l7 6-7 6zM12.5 6l7 6-7 6z"/>',
};

function icon(name, cls = '') {
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}
