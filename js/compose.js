// Stage 1 + 2: read the source into a 1-bit grid, then lay out the ident
// (mark, wordmark, racing stripes, tagline) on a flat 2D canvas.

export const ASPECTS = {
  '3:4': [1536, 2048],
  '4:5': [1600, 2000],
  '1:1': [1800, 1800],
  '9:16': [1350, 2400],
  '16:9': [2400, 1350],
};

const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
};

// ---------- source → ink grid ----------

export function analyze(src, o) {
  const sw = src.naturalWidth || src.width;
  const sh = src.naturalHeight || src.height;
  const s = Math.min(1, o.res / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * s));
  const h = Math.max(1, Math.round(sh * s));
  const c = mk(w, h);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const n = w * h;
  const lum = new Float32Array(n);
  const al = new Uint8Array(n);
  let transparent = 0;
  for (let i = 0; i < n; i++) {
    al[i] = d[i * 4 + 3];
    if (al[i] < 128) transparent++;
    lum[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
  }

  const t = o.threshold;
  let mode = o.mode;
  if (mode === 'auto') {
    if (transparent > n * 0.04) mode = 'alpha';
    else {
      let dark = 0, cnt = 0;
      const chk = (i) => { cnt++; if (lum[i] < t) dark++; };
      for (let xx = 0; xx < w; xx++) { chk(xx); chk((h - 1) * w + xx); }
      for (let y = 0; y < h; y++) { chk(y * w); chk(y * w + w - 1); }
      mode = dark > cnt / 2 ? 'light' : 'dark';
    }
  }

  const ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (mode === 'alpha') ink[i] = al[i] >= 128 ? 1 : 0;
    else if (al[i] < 128) ink[i] = 0;
    else ink[i] = mode === 'dark' ? (lum[i] < t ? 1 : 0) : (lum[i] >= t ? 1 : 0);
  }

  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let xx = 0; xx < w; xx++) {
      if (!ink[y * w + xx]) continue;
      if (xx < x0) x0 = xx; if (xx > x1) x1 = xx;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return { empty: true, mode };

  // crop to the ink and add a one-cell empty border so the outside flood can wrap around
  const cw = x1 - x0 + 3, ch = y1 - y0 + 3;
  const cut = new Uint8Array(cw * ch);
  for (let y = y0; y <= y1; y++) {
    for (let xx = x0; xx <= x1; xx++) cut[(y - y0 + 1) * cw + (xx - x0 + 1)] = ink[y * w + xx];
  }
  return { w: cw, h: ch, ink: cut, fill: interior(cut, cw, ch, o.seal), mode };
}

function dilate(m, w, h, r) {
  if (r <= 0) return m.slice();
  const t = new Uint8Array(w * h), out = new Uint8Array(w * h);
  const pre = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) pre[x + 1] = pre[x] + m[row + x];
    for (let x = 0; x < w; x++) {
      t[row + x] = pre[Math.min(w, x + r + 1)] - pre[Math.max(0, x - r)] > 0 ? 1 : 0;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) pre[y + 1] = pre[y] + t[y * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = pre[Math.min(h, y + r + 1)] - pre[Math.max(0, y - r)] > 0 ? 1 : 0;
    }
  }
  return out;
}

// Cells enclosed by ink. `r` seals gaps up to ~2r cells wide before the flood.
function interior(ink, w, h, r) {
  const wall = dilate(ink, w, h, r);
  const reach = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const push = (i) => { if (!wall[i] && !reach[i]) { reach[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (qh < qt) {
    const i = q[qh++], x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < w * (h - 1)) push(i + w);
  }
  const outside = dilate(reach, w, h, r);
  const f = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = !ink[i] && !outside[i] ? 1 : 0;
  return f;
}

function maskCanvas(m, w, h) {
  const c = mk(w, h);
  const x = c.getContext('2d');
  const id = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = 255;
    id.data[i * 4 + 3] = 255;
  }
  x.putImageData(id, 0, 0);
  return c;
}

// ---------- colour helpers ----------

export function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}

function tint(mask, color) {
  const c = mk(mask.width, mask.height);
  const x = c.getContext('2d');
  x.drawImage(mask, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------- type ----------

function trackedWidth(ctx, text, track) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width;
  return w + track * Math.max(0, [...text].length - 1);
}

function drawTracked(ctx, text, x, y, track, stroke) {
  for (const ch of text) {
    if (stroke) ctx.strokeText(ch, x, y); else ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + track;
  }
}

// Wordmark as a white mask, sheared for the forward lean.
function wordMask(s, fontPx) {
  const probe = mk(4, 4).getContext('2d');
  probe.font = `${fontPx}px "${s.font}"`;
  const track = s.track * fontPx;
  const text = s.name.toUpperCase();
  const tw = trackedWidth(probe, text, track);
  const m = probe.measureText('H');
  const cap = m.actualBoundingBoxAscent || fontPx * 0.72;
  const pad = Math.ceil(fontPx * 0.25); // room for outline strokes and overhanging glyphs
  const lean = s.shear * cap;
  const c = mk(tw + lean + pad * 2, cap + pad * 2);
  const x = c.getContext('2d');
  x.font = probe.font;
  x.fillStyle = x.strokeStyle = '#fff';
  x.textBaseline = 'alphabetic';
  const base = pad + cap;
  x.setTransform(1, 0, -s.shear, 1, s.shear * base, 0);
  if (s.wordStyle === 'outline') {
    x.lineWidth = Math.max(2, fontPx * 0.045);
    x.lineJoin = 'round';
    drawTracked(x, text, pad, base, track, true);
  } else {
    drawTracked(x, text, pad, base, track, false);
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  if (s.wordStyle === 'sliced') {
    const p = Math.max(4, Math.round(cap / 9));
    x.globalCompositeOperation = 'destination-out';
    for (let y = pad + p * 0.62; y < c.height; y += p) x.fillRect(0, y, c.width, p * 0.38);
  }
  return { mask: c, cap, pad, w: tw + lean, lean };
}

// ---------- layout ----------

export function compose(s, A, out) {
  const [W, H] = ASPECTS[s.aspect];
  out.width = W; out.height = H;
  const x = out.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'source-over';
  x.fillStyle = '#000';
  x.fillRect(0, 0, W, H);
  const P = s.pal;

  const hasMark = A && !A.empty && s.layout !== 'word';
  const hasWord = s.layout !== 'mark' && s.name.trim().length > 0;
  const hasTag = s.tagline.trim().length > 0;

  // sizes follow the short side so every frame keeps the same proportions
  const U = Math.min(W, H);
  let markH = 0, markW = 0;
  if (hasMark) {
    markH = s.markSize * U * (4 / 3);
    markW = markH * A.w / A.h;
    const maxW = (s.layout === 'side' ? 0.42 : 0.82) * W;
    if (markW > maxW) { markW = maxW; markH = markW * A.h / A.w; }
    if (markH > 0.8 * H) { markH = 0.8 * H; markW = markH * A.w / A.h; }
  }

  // wordmark size, auto-fit to the frame
  let fontPx = s.wordSize * U;
  let word = hasWord ? wordMask(s, fontPx) : null;
  const room = (s.layout === 'side' && hasMark ? 0.86 * W - markW - 0.04 * W : 0.86 * W);
  if (word && word.w > room) {
    fontPx *= room / word.w;
    word = wordMask(s, fontPx);
  }
  const cap = word ? word.cap : fontPx * 0.72;
  const unit = Math.max(1, fontPx / 90);
  const extPx = word ? s.extrude * unit : 0;

  // tagline metrics
  let tagPx = Math.max(10, s.tagSize * fontPx);
  const tagText = s.tagline.toUpperCase();
  x.font = `600 ${tagPx}px "Archivo"`;
  let tagW = hasTag ? trackedWidth(x, tagText, s.tagTrack * tagPx) : 0;
  if (tagW > room) { tagPx *= room / tagW; tagW = room; }
  const tagFont = `600 ${tagPx}px "Archivo"`;
  const tagTrack = s.tagTrack * tagPx;
  const tagCap = tagPx * 0.72;

  // stripes metrics
  const nS = hasWord ? s.stripes : 0;
  const sT = Math.max(2, s.stripeT * fontPx);
  const sG = sT * s.stripeGap;
  const stripesH = nS ? nS * sT + (nS - 1) * sG : 0;

  const g2 = cap * 0.22;
  const g3 = tagPx * 0.9;
  const blockW = Math.max(word ? word.w : 0, tagW);
  const blockH = (word ? cap + extPx : 0) + (nS ? g2 + stripesH : 0) + (hasTag ? g3 + tagCap : 0);

  let mx = 0, my = 0, bx = 0, by = 0, stripeX0 = 0;
  if (s.layout === 'side' && hasMark) {
    const gap = 0.035 * W;
    const totalW = markW + gap + blockW;
    mx = (W - totalW) / 2;
    const gh = Math.max(markH, blockH);
    my = (H - gh) / 2 + (gh - markH) / 2;
    bx = mx + markW + gap;
    by = my + markH / 2 - blockH / 2;
    stripeX0 = bx - s.reach * W;
  } else {
    const gap = hasMark && (word || hasTag) ? 0.045 * H : 0;
    const groupH = markH + gap + blockH;
    my = (H - groupH) / 2;
    mx = (W - markW) / 2;
    by = my + markH + gap;
    bx = (W - blockW) / 2;
    stripeX0 = bx + (word ? (blockW - word.w) / 2 : 0) - s.reach * W;
  }
  // left edge of the wordmark inside the block
  const wx0 = word && s.layout !== 'side' ? bx + (blockW - word.w) / 2 : bx;

  // racing stripes behind everything
  let cursor = by + (word ? cap + extPx : 0);
  if (nS) {
    cursor += g2;
    const x1 = word ? wx0 + word.w - word.lean * 0.3 : bx + blockW;
    for (let i = 0; i < nS; i++) {
      const y = cursor + i * (sT + sG);
      const sx = stripeX0 + i * sT * 1.6;
      x.fillStyle = P.stripes[i % P.stripes.length];
      x.beginPath();
      const r = sT / 2;
      x.moveTo(sx + r, y);
      x.lineTo(x1, y);
      x.lineTo(x1, y + sT);
      x.lineTo(sx + r, y + sT);
      x.arc(sx + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
      x.fill();
    }
    cursor += stripesH;
  }

  // the mark
  if (hasMark) {
    x.imageSmoothingEnabled = false;
    const scaleMask = (m) => {
      const c = mk(markW, markH);
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = false;
      cx.drawImage(maskCanvas(m, A.w, A.h), 0, 0, c.width, c.height);
      return c;
    };
    if (s.fillStyle !== 'none') {
      const f = scaleMask(A.fill);
      if (s.fillStyle === 'sliced') {
        const cell = markH / A.h;
        const fx = f.getContext('2d');
        fx.globalCompositeOperation = 'destination-out';
        for (let y = cell * 0.55; y < f.height; y += cell) fx.fillRect(0, Math.round(y), f.width, Math.max(1, Math.round(cell * 0.45)));
      }
      x.drawImage(tint(f, P.fill), Math.round(mx), Math.round(my));
    }
    x.drawImage(tint(scaleMask(A.ink), P.line), Math.round(mx), Math.round(my));
  }

  // wordmark with stepped extrusion
  if (word) {
    const wx = wx0 - word.pad, wy = by - word.pad;
    const cache = new Map();
    for (let k = Math.round(s.extrude); k >= 1; k--) {
      const f = 0.5 + 0.5 * (1 - k / Math.max(1, s.extrude));
      const key = Math.round(f * 8);
      if (!cache.has(key)) cache.set(key, tint(word.mask, shade(P.ext, key / 8)));
      x.drawImage(cache.get(key), wx + k * unit, wy + k * unit);
    }
    x.drawImage(tint(word.mask, P.word), wx, wy);
  }

  // tagline
  if (hasTag) {
    const base = cursor + g3 + tagCap;
    const left = word ? wx0 : bx;
    const right = word ? wx0 + word.w - word.lean * 0.3 : bx + blockW;
    let tx = s.tagAlign === 'center' ? (left + right - tagW) / 2
      : s.tagAlign === 'left' ? left : right - tagW;
    if (!word) tx = (W - tagW) / 2;
    const minX = s.layout === 'side' && hasMark ? bx : 0.06 * W;
    tx = Math.min(Math.max(tx, minX), 0.94 * W - tagW);
    x.font = tagFont;
    x.fillStyle = P.tag;
    drawTracked(x, tagText, tx, base, tagTrack, false);
    if (s.accent) {
      x.fillStyle = P.accent;
      const h = tagPx * 1.05, sl = h * 0.32, th = Math.max(2, tagPx * 0.13);
      const ax = tx - tagPx * 0.9;
      x.beginPath();
      x.moveTo(ax + sl, base - h * 0.86);
      x.lineTo(ax + sl + th, base - h * 0.86);
      x.lineTo(ax + th, base + h * 0.14);
      x.lineTo(ax, base + h * 0.14);
      x.fill();
    }
  }

  const box = hasMark
    ? { x: mx / W, y: my / H, w: markW / W, h: markH / H }
    : { x: bx / W, y: by / H, w: blockW / W, h: Math.max(blockH, 1) / H };
  return box;
}

// ---------- built-in samples (procedural, 1-bit) ----------

export function sample(kind) {
  const c = mk(72, 72);
  const x = c.getContext('2d');
  x.fillStyle = '#fff';
  x.fillRect(0, 0, 72, 72);
  x.strokeStyle = x.fillStyle = '#000';
  x.lineCap = 'round';
  if (kind === 'globe') {
    x.lineWidth = 3;
    x.beginPath(); x.arc(36, 36, 24, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 2;
    for (const rx of [8, 16]) { x.beginPath(); x.ellipse(36, 36, rx, 24, 0, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.moveTo(36, 12); x.lineTo(36, 60); x.stroke();
    for (const dy of [-14, 0, 14]) {
      const hw = Math.sqrt(24 * 24 - dy * dy);
      x.beginPath(); x.moveTo(36 - hw, 36 + dy); x.lineTo(36 + hw, 36 + dy); x.stroke();
    }
    x.lineWidth = 3.4;
    x.beginPath(); x.ellipse(36, 38, 34, 9, -0.28, 0.15 * Math.PI, 0.95 * Math.PI); x.stroke();
    x.beginPath(); x.ellipse(36, 38, 34, 9, -0.28, 1.12 * Math.PI, 1.9 * Math.PI); x.stroke();
  } else {
    // eye with rays
    x.lineWidth = 3;
    x.beginPath();
    x.moveTo(8, 36); x.quadraticCurveTo(36, 10, 64, 36); x.quadraticCurveTo(36, 62, 8, 36);
    x.stroke();
    x.beginPath(); x.arc(36, 36, 11, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#fff';
    x.beginPath(); x.arc(32, 32, 3.2, 0, Math.PI * 2); x.fill();
    x.lineWidth = 2.6;
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.12 + i * 0.095);
      x.beginPath();
      x.moveTo(36 + Math.cos(a) * 24, 40 + Math.sin(a) * 24);
      x.lineTo(36 + Math.cos(a) * 33, 40 + Math.sin(a) * 33);
      x.stroke();
    }
  }
  return c;
}
