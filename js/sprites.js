// Loads the car sprite sheets and repaints them in each driver's colours.
const loadImage = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('ImageMissing: ' + src)); i.src = src; });
export { loadImage };
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

const SHEETS = { top: { cell: 24, h: 24, n: 64 }, tilt: { cell: 24, h: 24, n: 32 }, chase: { cell: 72, h: 48, n: 32 } };
export async function carSheets(kind, drivers, levels = 0) {
  const img = await loadImage(`img/car_${kind}.png`), S = SHEETS[kind];
  return drivers.map(d => {
    const c = canvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const D = g.getImageData(0, 0, c.width, c.height), p = D.data, a = hex(d.color), b = hex(d.color2);
    for (let i = 0; i < p.length; i += 4) if (p[i + 3]) {
      const r = p[i], gr = p[i + 1], bl = p[i + 2], hi = Math.max(r, gr), lo = bl; let col = null, v = 0;
      if (r - gr > 38 && r > bl) { col = a; v = r / 225; } else if (gr - r > 38) { col = b; v = gr / 215; }
      const white = Math.max(0, (lo - 60) / 255) * .7;
      if (col) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, (col[k] * .86 + 26) * v + 255 * white * .6);
      if (levels) for (let k = 0; k < 3; k++) p[i + k] = Math.round(p[i + k] / 255 * levels) / levels * 255;
    }
    g.putImageData(D, 0, 0);
    return { c, ...S, draw(ctx, heading, x, y, scale = 1) { const f = ((Math.round(heading / 6.28319 * S.n) % S.n) + S.n) % S.n, w = S.cell * scale, h = S.h * scale; ctx.drawImage(c, f % 8 * S.cell, (f >> 3) * S.h, S.cell, S.h, Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h)); } };
  });
}

// Little letter-block sprites drawn from text: each character picks a colour.
export function glyph(rows, colors, scale = 1) {
  const c = canvas(rows[0].length * scale, rows.length * scale), g = c.getContext('2d');
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (colors[ch]) { g.fillStyle = colors[ch]; g.fillRect(x * scale, y * scale, scale, scale); } }));
  return c;
}
export const PICKUP_ART = {
  cash: ['.####.', '##$###', '#$$$##', '##$$$#', '###$##', '.####.'], nitro: ['..##..', '.#$$#.', '.#$$#.', '.#$$#.', '.#$$#.', '.####.'],
  ammo: ['######', '#$##$#', '##$$##', '##$$##', '#$##$#', '######'], repair: ['######', '##$$##', '#$$$$#', '#$$$$#', '##$$##', '######'],
};
export const PICKUP_COLOR = { cash: '#ffd23c', nitro: '#3cc8ff', ammo: '#ff5a3c', repair: '#50e070' };
