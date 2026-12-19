import { ASPECTS, analyze, compose, sample, hexRgb } from './compose.js';
import { CRT } from './crt.js';
import { PALETTES, randomTagline } from './presets.js';

const FONTS = ['Archivo Black', 'Michroma', 'Krona One', 'Russo One', 'Righteous', 'Bowlby One'];

const state = {
  // source
  mode: 'auto', threshold: 128, res: 320, seal: 2, fillStyle: 'solid',
  // ident
  layout: 'stack', name: 'MERIDIAN', tagline: 'PLANETARY OBSERVATION NETWORK',
  font: 'Archivo Black', wordSize: 0.1, shear: 0.22, extrude: 10, wordStyle: 'solid', track: 0.02,
  markSize: 0.3, stripes: 3, stripeT: 0.085, stripeGap: 0.6, reach: 0.08,
  tagSize: 0.2, tagTrack: 0.3, tagAlign: 'right', accent: true,
  // palette
  preset: 'phosphor', pal: structuredClone(PALETTES.phosphor),
  // tube
  bloom: 0.55, bloomWide: 0.4, radius: 1.2, chroma: 0.004, shift: 3, barrel: 0.035,
  grille: 0.8, scan: 0.7, smear: 2, smearAmt: 0.8, noise: 0.03, vig: 0.5,
  drips: 0.6, specks: 0.6, hot: 0.35, gain: 1.35, seed: 7,
  // output
  aspect: '3:4',
};

const ANALYZE = new Set(['mode', 'threshold', 'res', 'seal']);
const TUBE = new Set(['bloom', 'bloomWide', 'radius', 'chroma', 'shift', 'barrel', 'grille', 'scan',
  'smear', 'smearAmt', 'noise', 'vig', 'drips', 'specks', 'hot', 'gain', 'seed']);

const pct = (v) => `${Math.round(v * 100)}%`;
const SECTIONS = [
  ['01', 'Source', [
    { type: 'source' },
    { k: 'mode', type: 'seg', label: 'Ink', options: [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light'], ['alpha', 'Alpha']] },
    { k: 'threshold', type: 'range', label: 'Threshold', min: 1, max: 254, step: 1 },
    { k: 'res', type: 'range', label: 'Pixel grid', min: 24, max: 640, step: 4, fmt: (v) => `${v} px` },
    { k: 'seal', type: 'range', label: 'Seal gaps', min: 0, max: 10, step: 1 },
    { k: 'fillStyle', type: 'seg', label: 'Inside', options: [['none', 'Void'], ['solid', 'Solid'], ['sliced', 'Sliced']] },
  ]],
  ['02', 'Ident', [
    { k: 'layout', type: 'seg', label: 'Layout', options: [['stack', 'Stack'], ['side', 'Side'], ['mark', 'Mark'], ['word', 'Word']] },
    { k: 'markSize', type: 'range', label: 'Mark size', min: 0.1, max: 0.6, step: 0.01, fmt: pct },
    { k: 'name', type: 'text', label: 'Name', max: 22 },
    { k: 'font', type: 'select', label: 'Face', options: FONTS.map((f) => [f, f]) },
    { k: 'wordSize', type: 'range', label: 'Size', min: 0.04, max: 0.2, step: 0.002, fmt: pct },
    { k: 'shear', type: 'range', label: 'Lean', min: -0.1, max: 0.5, step: 0.01 },
    { k: 'track', type: 'range', label: 'Tracking', min: -0.05, max: 0.3, step: 0.005 },
    { k: 'extrude', type: 'range', label: 'Extrusion', min: 0, max: 24, step: 1 },
    { k: 'wordStyle', type: 'seg', label: 'Letters', options: [['solid', 'Solid'], ['sliced', 'Sliced'], ['outline', 'Outline']] },
    { k: 'stripes', type: 'range', label: 'Stripes', min: 0, max: 6, step: 1 },
    { k: 'stripeT', type: 'range', label: 'Stripe weight', min: 0.02, max: 0.25, step: 0.005 },
    { k: 'reach', type: 'range', label: 'Stripe reach', min: 0, max: 0.4, step: 0.01, fmt: pct },
    { k: 'tagline', type: 'text', label: 'Tagline', max: 64, dice: true },
    { k: 'tagSize', type: 'range', label: 'Tagline size', min: 0.08, max: 0.4, step: 0.01, fmt: pct },
    { k: 'tagTrack', type: 'range', label: 'Tagline tracking', min: 0, max: 0.8, step: 0.01 },
    { k: 'tagAlign', type: 'seg', label: 'Align', options: [['left', 'Left'], ['center', 'Center'], ['right', 'Right']] },
    { k: 'accent', type: 'check', label: 'Accent slash' },
  ]],
  ['03', 'Palette', [{ type: 'palette' }]],
  ['04', 'Tube', [
    { k: 'bloom', type: 'range', label: 'Bloom', min: 0, max: 1.5, step: 0.01 },
    { k: 'bloomWide', type: 'range', label: 'Haze', min: 0, max: 1.5, step: 0.01 },
    { k: 'radius', type: 'range', label: 'Glow radius', min: 0.4, max: 3, step: 0.05 },
    { k: 'chroma', type: 'range', label: 'Convergence', min: 0, max: 0.02, step: 0.0005, fmt: (v) => (v * 1000).toFixed(1) },
    { k: 'shift', type: 'range', label: 'RGB shift', min: 0, max: 12, step: 0.5, fmt: (v) => `${v} px` },
    { k: 'barrel', type: 'range', label: 'Curvature', min: 0, max: 0.15, step: 0.005 },
    { k: 'grille', type: 'range', label: 'Grille', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'scan', type: 'range', label: 'Scanlines', min: 0, max: 1, step: 0.01, fmt: pct },
    { k: 'smear', type: 'range', label: 'Tracking tears', min: 0, max: 4, step: 1 },
    { k: 'smearAmt', type: 'range', label: 'Tear strength', min: 0, max: 1.2, step: 0.01 },
    { k: 'drips', type: 'range', label: 'Drips', min: 0, max: 2, step: 0.01 },
    { k: 'specks', type: 'range', label: 'Specks', min: 0, max: 2, step: 0.01 },
    { k: 'noise', type: 'range', label: 'Grain', min: 0, max: 0.12, step: 0.001 },
    { k: 'vig', type: 'range', label: 'Vignette', min: 0, max: 1.2, step: 0.01 },
    { k: 'hot', type: 'range', label: 'Burn-in', min: 0, max: 1, step: 0.01 },
    { k: 'gain', type: 'range', label: 'Gain', min: 0.5, max: 2.5, step: 0.01 },
    { type: 'buttons', items: [['reroll', 'Reroll glitch']] },
  ]],
  ['05', 'Output', [
    { k: 'aspect', type: 'seg', label: 'Frame', options: Object.keys(ASPECTS).map((a) => [a, a]) },
    { type: 'buttons', items: [['export', 'Export PNG'], ['zoom', 'View 1:1']] },
  ]],
];

// ---------- DOM ----------

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const binders = [];

// The tube's readout under the preview: a Cellframe box (vendor/cellframe).
// rows are [label, value] pairs; alert turns the phosphor red.
function status(rows, alert = false) {
  const box = $('#status');
  const f = document.createDocumentFragment();
  const w = Math.max(...rows.map(([k]) => k.length));
  rows.forEach(([k, v], i) => {
    if (i) f.append('\n');
    if (k) f.append(k.padEnd(w + 2));
    const s = el('span', alert ? null : 'cf-h');
    s.textContent = v;
    f.append(s);
  });
  if (alert) box.dataset.cfTone = 'alert'; else delete box.dataset.cfTone;
  if (window.Cellframe) window.Cellframe.set(box, f);
  else box.textContent = rows.map((r) => r.join(' ')).join('\n');
}

function buildPanel() {
  const panel = $('#panel');
  for (const [num, title, controls] of SECTIONS) {
    const sec = el('section', 'sec');
    sec.append(el('h2', 'sec-h', `<span>${num}</span>${title}`));
    for (const c of controls) sec.append(control(c));
    panel.append(sec);
  }
}

function row(label, field, out) {
  const r = el('label', 'row');
  r.append(el('span', 'lbl', label), field);
  if (out) r.append(out);
  return r;
}

function control(c) {
  if (c.type === 'source') return sourceControl();
  if (c.type === 'palette') return paletteControl();
  if (c.type === 'buttons') {
    const r = el('div', 'btns');
    for (const [id, text] of c.items) {
      const b = el('button', 'btn', text);
      b.id = `btn-${id}`;
      r.append(b);
    }
    return r;
  }
  if (c.type === 'range') {
    const i = el('input');
    Object.assign(i, { type: 'range', min: c.min, max: c.max, step: c.step });
    const out = el('output', 'val');
    const fmt = c.fmt || ((v) => (Number.isInteger(c.step) ? v : (+v).toFixed(2)));
    i.addEventListener('input', () => { state[c.k] = +i.value; out.textContent = fmt(+i.value); changed(c.k); });
    binders.push(() => { i.value = state[c.k]; out.textContent = fmt(state[c.k]); });
    return row(c.label, i, out);
  }
  if (c.type === 'seg') {
    const g = el('div', 'seg');
    for (const [val, text] of c.options) {
      const b = el('button', '', text);
      b.type = 'button';
      b.addEventListener('click', (e) => { e.preventDefault(); state[c.k] = val; sync(); changed(c.k); });
      binders.push(() => b.setAttribute('aria-pressed', String(state[c.k] === val)));
      g.append(b);
    }
    const r = el('div', 'row');
    r.append(el('span', 'lbl', c.label), g);
    return r;
  }
  if (c.type === 'select') {
    const s = el('select');
    for (const [val, text] of c.options) s.append(new Option(text, val));
    s.addEventListener('change', () => { state[c.k] = s.value; changed(c.k); });
    binders.push(() => { s.value = state[c.k]; });
    return row(c.label, s);
  }
  if (c.type === 'text') {
    const i = el('input');
    Object.assign(i, { type: 'text', maxLength: c.max, spellcheck: false });
    i.addEventListener('input', () => { state[c.k] = i.value; changed(c.k); });
    binders.push(() => { i.value = state[c.k]; });
    if (!c.dice) return row(c.label, i);
    const wrap = el('div', 'with-dice');
    const d = el('button', 'dice', '⟳');
    d.type = 'button';
    d.title = 'Generate a corporate division';
    d.addEventListener('click', (e) => { e.preventDefault(); state[c.k] = randomTagline(); sync(); changed(c.k); });
    wrap.append(i, d);
    return row(c.label, wrap);
  }
  if (c.type === 'check') {
    const i = el('input');
    i.type = 'checkbox';
    i.addEventListener('change', () => { state[c.k] = i.checked; changed(c.k); });
    binders.push(() => { i.checked = state[c.k]; });
    return row(c.label, i);
  }
  return el('div');
}

function sourceControl() {
  const box = el('div', 'source');
  box.innerHTML = `
    <div class="btns">
      <label class="btn file">Load image<input type="file" accept="image/*" hidden></label>
      <button class="btn" data-sample="globe" type="button">Globe</button>
      <button class="btn" data-sample="eye" type="button">Eye</button>
    </div>
    <p class="note">Drop, paste or load any image. Black-on-white line art and pixel art read best. Nothing leaves your browser.</p>`;
  $('input', box).addEventListener('change', (e) => e.target.files[0] && loadFile(e.target.files[0]));
  box.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', () => {
    setSource(sample(b.dataset.sample), b.dataset.sample.toUpperCase());
  }));
  return box;
}

function paletteControl() {
  const box = el('div', 'palette');
  const chips = el('div', 'chips');
  for (const [id, p] of Object.entries(PALETTES)) {
    const b = el('button', 'chip');
    b.type = 'button';
    b.innerHTML = `<i style="background:${p.line}"></i><i style="background:${p.word}"></i><i style="background:${p.stripes[2]}"></i><span>${p.label}</span>`;
    b.addEventListener('click', () => {
      state.preset = id;
      state.pal = structuredClone(p);
      sync(); changed('pal');
    });
    binders.push(() => b.setAttribute('aria-pressed', String(state.preset === id)));
    chips.append(b);
  }
  box.append(chips);
  const grid = el('div', 'swatches');
  const sw = (label, get, set) => {
    const l = el('label', 'sw');
    const i = el('input');
    i.type = 'color';
    i.addEventListener('input', () => { set(i.value); state.preset = ''; sync(); changed('pal'); });
    binders.push(() => { i.value = get(); });
    l.append(i, el('span', '', label));
    grid.append(l);
  };
  for (const [k, label] of [['line', 'Line'], ['fill', 'Inside'], ['word', 'Letters'], ['ext', 'Extrusion'], ['tag', 'Tagline'], ['accent', 'Accent']]) {
    sw(label, () => state.pal[k], (v) => { state.pal[k] = v; });
  }
  for (let i = 0; i < 6; i++) sw(`Stripe ${i + 1}`, () => state.pal.stripes[i], (v) => { state.pal.stripes[i] = v; });
  box.append(grid);
  return box;
}

function sync() {
  for (const b of binders) b();
  const [r, g, b] = hexRgb(state.pal.line).map((v) => Math.round(v + (255 - v) * 0.22));
  document.documentElement.style.setProperty('--acc', `rgb(${r},${g},${b})`);
}

// ---------- pipeline ----------

const view = $('#view');
const flat = document.createElement('canvas');
let crt, srcImage = null, srcName = 'GLOBE', A = null, box = { x: 0.3, y: 0.3, w: 0.4, h: 0.3 };
const dirty = { analyze: true, compose: true };
let queued = false, zoom = false;

function changed(k) {
  if (ANALYZE.has(k)) dirty.analyze = dirty.compose = true;
  else if (!TUBE.has(k)) dirty.compose = true;
  schedule();
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(frame);
}

async function frame() {
  queued = false;
  if (dirty.compose) await document.fonts.load(`40px "${state.font}"`).catch(() => {});
  if (dirty.analyze && srcImage) { A = analyze(srcImage, state); dirty.analyze = false; }
  if (dirty.compose) {
    box = compose(state, A, flat);
    crt.setSource(flat);
    dirty.compose = false;
    if (A && A.empty) status([['', 'NO INK FOUND'], ['', 'TRY ANOTHER THRESHOLD'], ['', 'OR INK MODE']], true);
    else status([['SOURCE', srcName], ['GRID', A ? `${A.w - 2}×${A.h - 2}` : '—'], ['INK', A ? A.mode.toUpperCase() : '—']]);
  }
  draw();
}

function bands() {
  let s = state.seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  const out = [];
  for (let i = 0; i < state.smear; i++) {
    const y = box.y + box.h * (0.2 + 0.7 * rnd());
    const h = 0.003 + 0.009 * rnd();
    const off = (rnd() < 0.5 ? -1 : 1) * (0.006 + 0.02 * rnd());
    out.push([y, h, off, state.smearAmt * (0.6 + 0.4 * rnd())]);
  }
  return out;
}

function params(outH) {
  const p = {};
  for (const k of TUBE) p[k] = state[k];
  p.outH = outH;
  p.bands = bands();
  p.base = hexRgb(state.pal.line).map((v) => 0.004 + (v / 255) * 0.01);
  return p;
}

function draw() {
  const [W, H] = ASPECTS[state.aspect];
  const stage = $('#stage');
  const dpr = window.devicePixelRatio || 1;
  let cw, ch;
  if (zoom) {
    cw = W; ch = H;
    view.style.width = `${W / dpr}px`;
    view.style.height = `${H / dpr}px`;
  } else {
    const r = stage.getBoundingClientRect();
    const fit = Math.min((r.width - 48) / W, (r.height - 48) / H);
    const css = [W * fit, H * fit];
    view.style.width = `${css[0]}px`;
    view.style.height = `${css[1]}px`;
    cw = Math.min(W, Math.round(css[0] * dpr));
    ch = Math.min(H, Math.round(css[1] * dpr));
  }
  if (view.width !== cw || view.height !== ch) { view.width = cw; view.height = ch; }
  stage.classList.toggle('zoom', zoom);
  crt.render(params(H), cw, ch);
  $('#size').textContent = `${W} × ${H}`;
}

function setSource(img, name) {
  srcImage = img;
  srcName = name;
  dirty.analyze = dirty.compose = true;
  schedule();
}

function loadFile(file) {
  if (!file.type.startsWith('image/')) return;
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const name = file.name.replace(/\.[^.]+$/, '').toUpperCase().slice(0, 24);
    setSource(img, name);
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

async function exportPNG() {
  const [W, H] = ASPECTS[state.aspect];
  view.width = W; view.height = H;
  crt.render(params(H), W, H);
  const blob = await new Promise((r) => view.toBlob(r, 'image/png'));
  draw();
  const a = document.createElement('a');
  const slug = (state.name || 'ident').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.href = URL.createObjectURL(blob);
  a.download = `burn-in-${slug || 'ident'}.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- boot ----------

function boot() {
  buildPanel();
  sync();
  try {
    crt = new CRT(view);
  } catch (e) {
    status([['', e.message.toUpperCase()]], true);
    return;
  }
  $('#btn-reroll').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 1000); draw(); });
  $('#btn-export').addEventListener('click', exportPNG);
  $('#btn-zoom').addEventListener('click', (e) => {
    zoom = !zoom;
    e.target.textContent = zoom ? 'Fit to view' : 'View 1:1';
    draw();
  });

  const stage = $('#stage');
  stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('drag'); });
  stage.addEventListener('dragleave', () => stage.classList.remove('drag'));
  stage.addEventListener('drop', (e) => {
    e.preventDefault();
    stage.classList.remove('drag');
    const f = e.dataTransfer.files[0];
    if (f) loadFile(f);
  });
  window.addEventListener('paste', (e) => {
    const item = [...e.clipboardData.items].find((i) => i.type.startsWith('image/'));
    if (item) loadFile(item.getAsFile());
  });
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'r') $('#btn-reroll').click();
  });
  new ResizeObserver(() => { if (!queued) draw(); }).observe(stage);

  setSource(sample('globe'), 'GLOBE');

  // Small scripting hook (used to make the README and share images).
  window.BURNIN = {
    state,
    async set(patch) {
      if (patch.preset) { state.preset = patch.preset; state.pal = structuredClone(PALETTES[patch.preset]); }
      const { preset, sample: kind, ...rest } = patch;
      Object.assign(state, rest);
      if (kind) { srcImage = sample(kind); srcName = kind.toUpperCase(); }
      sync();
      dirty.analyze = dirty.compose = true;
      await frame();
    },
    // full-size render copied to a 2D canvas; `flat` skips the tube
    capture(flatOnly = false) {
      const [W, H] = ASPECTS[state.aspect];
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      if (flatOnly) c.getContext('2d').drawImage(flat, 0, 0);
      else {
        view.width = W; view.height = H;
        crt.render(params(H), W, H);
        c.getContext('2d').drawImage(view, 0, 0);
        draw();
      }
      return c;
    },
  };
}

boot();
