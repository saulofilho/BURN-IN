/*
 * Cellframe — a framework-free TUI kit for the web.
 * Phase 0 (cell model), Phase 1 (box), Phase 2 (table, bar, spark, spin),
 * Phase 3 (controls: button, check, radio, input), Phase 4 (window, burst).
 *
 *   <pre class="tui" data-tui="box" data-weight="double" data-title="STATUS">…</pre>
 *   <pre class="tui" data-tui="table" data-align="l r">NAME | SIZE …</pre>
 *   <span data-tui="bar" data-value="0.88" data-cols="16" data-percent></span>
 *   <span data-tui="spark" data-values="1 3 5 8 5 3"></span>
 *   <span data-tui="spin" data-label="Loading"></span>
 *   <button data-tui="button" data-hotkey="o">OK</button>
 *   <label data-tui="check"><input type="checkbox"> Sound</label>
 *   <span data-tui="input" data-cols="12"><input></span>
 *   <pre class="tui" data-tui="window" data-title="ABOUT" data-close hidden>…</pre>
 *
 * Everything is counted in whole monospace cells. The words stay as text in
 * the DOM; drawn edges and fills are aria-hidden.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Cellframe = api;
  if (typeof document !== 'undefined') api.boot();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ── glyphs ────────────────────────────────────────────────────────────
  // l/r/x: tees and cross for a rule in the box's own weight (===)
  // ll/lr/lx/lh: tees, cross and line for a light rule (---)
  // t/b: tees where a column meets the top / bottom edge
  const WEIGHTS = {
    light:  { tl: '┌', tr: '┐', bl: '└', br: '┘', h: '─', v: '│', l: '├', r: '┤', x: '┼', t: '┬', b: '┴', ll: '├', lr: '┤', lx: '┼', lh: '─' },
    heavy:  { tl: '┏', tr: '┓', bl: '┗', br: '┛', h: '━', v: '┃', l: '┣', r: '┫', x: '╋', t: '┳', b: '┻', ll: '┠', lr: '┨', lx: '╂', lh: '─' },
    double: { tl: '╔', tr: '╗', bl: '╚', br: '╝', h: '═', v: '║', l: '╠', r: '╣', x: '╬', t: '╦', b: '╩', ll: '╟', lr: '╢', lx: '╫', lh: '─' },
    round:  { tl: '╭', tr: '╮', bl: '╰', br: '╯', h: '─', v: '│', l: '├', r: '┤', x: '┼', t: '┬', b: '┴', ll: '├', lr: '┤', lx: '┼', lh: '─' },
  };
  const EIGHTHS = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];
  const SPARK = '▁▂▃▄▅▆▇█';
  const SPINNERS = {
    braille: '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏',
    line: '|/-\\',
    quarter: '▖▘▝▗',
    shade: '░▒▓█▓▒',
  };

  // ── cell text helpers (one code point = one cell) ─────────────────────
  const cps = (s) => Array.from(s);
  const width = (s) => cps(s).length;
  const rep = (ch, n) => (n > 0 ? ch.repeat(n) : '');
  function fit(s, n) {
    const c = cps(s);
    if (c.length <= n) return s;
    if (n <= 0) return '';
    return c.slice(0, n - 1).join('') + '…';
  }
  function align(s, n, how) {
    const free = n - width(s);
    if (free <= 0) return [0, 0];
    if (how === 'r') return [free, 0];
    if (how === 'c') return [Math.floor(free / 2), free - Math.floor(free / 2)];
    return [0, free];
  }
  const runsWidth = (line) => line.reduce((n, r) => n + width(r.t), 0);
  const runsText = (line) => line.map((r) => r.t).join('');
  const ruleOf = (line) => {
    const t = runsText(line).trim();
    return t === '---' ? 'light' : t === '===' ? 'own' : null;
  };

  // Cut a line of runs to n cells; mark the cut with …. A widget run (bar,
  // spark, spin) is never cut: if it does not fit, it is left out.
  function clipRuns(line, n) {
    const out = [];
    let left = n;
    for (const r of line) {
      if (left <= 0) break;
      const w = width(r.t);
      if (w <= left) { out.push(r); left -= w; }
      else if (r.widget) { left = 0; }
      else { out.push({ ...r, t: fit(r.t, left) }); left = 0; }
    }
    if (runsWidth(line) > n && out.length && !out[out.length - 1].widget) {
      const last = out[out.length - 1];
      const c = cps(last.t);
      if (c[c.length - 1] !== '…') { c[c.length - 1] = '…'; out[out.length - 1] = { ...last, t: c.join('') }; }
    }
    return out;
  }

  // ── pure layout: shared ───────────────────────────────────────────────
  // Rows are lists of segments {k, t, w?, widget?, head?}:
  //   k = 'edge' (drawn, aria-hidden) | 'title' | 'foot' | 'text'
  //
  // notch: cut a label into a drawn edge row (corners included).
  function notch(base, label, how, kind) {
    const plain = [{ k: 'edge', t: base }];
    if (!label) return plain;
    const c = cps(base);
    const inner = c.length - 2;
    const room = inner - 4; // h + space + label + space + h
    if (room < 1) return plain;
    const t = fit(label, room);
    const free = inner - width(t) - 2;
    let a = 1;
    if (how === 'center') a = Math.floor(free / 2);
    else if (how === 'right') a = free - 1;
    return [
      { k: 'edge', t: c.slice(0, 1 + a).join('') + ' ' },
      { k: kind, t },
      { k: 'edge', t: ' ' + c.slice(1 + a + width(t) + 2).join('') },
    ];
  }

  // A box line that starts with '::right ' or '::center ' is placed that way
  // in whole cells (for a row of buttons). The marker is not drawn.
  const ALIGN_RE = /^::(right|center)(?: |$)/;
  function lineAlign(line) {
    const first = line[0];
    const m = first && !first.widget && first.t.match(ALIGN_RE);
    if (!m) return line;
    const rest = first.t.slice(m[0].length);
    const out = rest ? [{ ...first, t: rest }, ...line.slice(1)] : line.slice(1);
    out.align = m[1];
    return out;
  }

  // ── Phase 1: box ──────────────────────────────────────────────────────
  function layoutBox(lines, o = {}) {
    lines = lines.map(lineAlign);
    const g = WEIGHTS[o.weight] || WEIGHTS.light;
    const pad = Number.isFinite(o.pad) ? Math.max(0, o.pad) : 1;
    const content = lines.reduce((m, l) => (ruleOf(l) ? m : Math.max(m, runsWidth(l))), 0);
    const label = (s) => (s ? width(s) + 4 : 0);
    const reserve = (o.reserve | 0) * 2;
    let inner = Math.max(content + pad * 2, label(o.title) + reserve, label(o.foot), reserve ? reserve + 1 : 0);
    if (o.cols > 0) inner = Math.max(o.cols - 2, 0);

    const body = lines.slice();
    while (o.rows > 0 && body.length < o.rows) body.push([]);

    const rows = [notch(g.tl + rep(g.h, inner) + g.tr, o.title, o.titleAlign, 'title')];
    const avail = Math.max(inner - pad * 2, 0);
    for (const line of body) {
      const rule = ruleOf(line);
      if (rule) {
        const own = rule === 'own';
        rows.push([{ k: 'edge', t: (own ? g.l : g.ll) + rep(own ? g.h : g.lh, inner) + (own ? g.r : g.lr) }]);
        continue;
      }
      const clipped = clipRuns(line, avail);
      const used = runsWidth(clipped);
      const free = Math.max(avail - used, 0);
      const lead = line.align === 'right' ? free : line.align === 'center' ? Math.floor(free / 2) : 0;
      rows.push([
        { k: 'edge', t: g.v + rep(' ', Math.min(pad, inner) + lead) },
        ...clipped.map((r) => ({ ...r, k: 'text' })),
        { k: 'edge', t: rep(' ', inner - Math.min(pad, inner) - lead - used) + g.v },
      ]);
    }
    rows.push(notch(g.bl + rep(g.h, inner) + g.br, o.foot, o.footAlign, 'foot'));
    return rows;
  }

  // ── Phase 2: table ────────────────────────────────────────────────────
  // Split a line of runs into cells at '|'. Each cell is a list of runs,
  // trimmed. Widget runs never contain '|'.
  function splitCells(line) {
    const cells = [[]];
    for (const r of line) {
      if (r.widget) { cells[cells.length - 1].push(r); continue; }
      r.t.split('|').forEach((p, i) => {
        if (i) cells.push([]);
        if (p) cells[cells.length - 1].push({ ...r, t: p });
      });
    }
    return cells.map(trimRuns);
  }
  function trimRuns(runs) {
    const out = runs.map((r) => ({ ...r }));
    while (out.length && !out[0].widget && !out[0].t.trimStart()) out.shift();
    while (out.length && !out[out.length - 1].widget && !out[out.length - 1].t.trimEnd()) out.pop();
    if (out.length && !out[0].widget) out[0].t = out[0].t.trimStart();
    if (out.length && !out[out.length - 1].widget) out[out.length - 1].t = out[out.length - 1].t.trimEnd();
    return out;
  }

  // lines: lines of runs, cells split by '|'; '---' / '===' lines are rules.
  // o: weight, title, titleAlign, foot, footAlign, cols (outer width),
  //    align ('l r c' per column), header (default true), pad (default 1)
  function layoutTable(lines, o = {}) {
    const g = WEIGHTS[o.weight] || WEIGHTS.light;
    const pad = Number.isFinite(o.pad) ? Math.max(0, o.pad) : 1;
    const src = lines.map((l) => ruleOf(l) || splitCells(l));
    const data = src.filter((r) => typeof r !== 'string');
    const n = data.reduce((m, r) => Math.max(m, r.length), 1);
    const aligns = (o.align || '').trim().split(/\s+/).map((a) => a[0]);
    const widths = Array.from({ length: n }, (_, c) =>
      data.reduce((m, r) => Math.max(m, r[c] ? runsWidth(r[c]) : 0), 1));

    // outer width = edges + separators + cells
    const outer = () => n + 1 + widths.reduce((s, w) => s + w + pad * 2, 0);
    const label = (s) => (s ? width(s) + 4 : 0);
    let want = o.cols > 0 ? o.cols : Math.max(outer(), label(o.title) + 2, label(o.foot) + 2);
    // grow or shrink the last column first, then the widest ones, never below 1
    let diff = want - outer();
    if (diff > 0) widths[n - 1] += diff;
    while (diff < 0) {
      let i = widths.lastIndexOf(Math.max(...widths));
      if (widths[i] <= 1) break;
      widths[i] -= 1; diff += 1;
    }

    const line = (l, h, x, r) => l + widths.map((w) => rep(h, w + pad * 2)).join(x) + r;
    const rows = [notch(line(g.tl, g.h, g.t, g.tr), o.title, o.titleAlign, 'title')];
    const header = o.header !== false && data.length > 1;
    let seen = 0;
    src.forEach((r, i) => {
      if (typeof r === 'string') {
        rows.push([{ k: 'edge', t: r === 'own' ? line(g.l, g.h, g.x, g.r) : line(g.ll, g.lh, g.lx, g.lr) }]);
        return;
      }
      const head = header && seen === 0;
      seen += 1;
      const row = [{ k: 'edge', t: g.v }];
      for (let c = 0; c < n; c++) {
        const cell = clipRuns(r[c] || [], widths[c]);
        const [a, b] = align(runsText(cell), widths[c], aligns[c]);
        row.push({ k: 'edge', t: rep(' ', pad + a) });
        for (const run of cell) row.push({ ...run, k: 'text', head });
        row.push({ k: 'edge', t: rep(' ', b + (widths[c] - a - b - runsWidth(cell)) + pad) + (c < n - 1 ? g.v : '') });
      }
      row.push({ k: 'edge', t: g.v });
      rows.push(row);
      if (head && typeof src[i + 1] !== 'string') rows.push([{ k: 'edge', t: line(g.l, g.h, g.x, g.r) }]);
    });
    rows.push(notch(line(g.bl, g.h, g.b, g.br), o.foot, o.footAlign, 'foot'));
    return { rows, data, widths, header };
  }

  // ── Phase 4: window ───────────────────────────────────────────────────
  // A box whose title is centred; with o.close a close glyph [■] is cut into
  // the top edge at the left: ╔═[■]════ TITLE ════╗. Windows default to double.
  function layoutWindow(lines, o = {}) {
    const weight = o.weight || 'double';
    const g = WEIGHTS[weight] || WEIGHTS.double;
    const rows = layoutBox(lines, { ...o, weight, titleAlign: o.titleAlign || 'center', reserve: o.close ? 4 : 0 });
    if (!o.close) return rows;
    const top = rows[0];
    const c = cps(top[0].t);
    // room for corner, one line, [■], and one more line before the title
    if (c.length < 6 || c.slice(1, 5).some((ch) => ch !== g.h)) return rows;
    rows[0] = [
      { k: 'edge', t: c[0] + c[1] + '[' },
      { k: 'close', t: '■' },
      { k: 'edge', t: ']' + c.slice(5).join('') },
      ...top.slice(1),
    ];
    return rows;
  }

  // One frame of the exploding window: an empty box of whole cells, centred
  // in the window's W × H cells. Step k of n grows linearly (no easing);
  // k = n is the full window.
  function burstFrame(W, H, k, n, weight) {
    const g = WEIGHTS[weight] || WEIGHTS.double;
    const t = Math.min(Math.max(k / n, 0), 1);
    const w = Math.max(2, Math.min(W, 2 + Math.round((W - 2) * t)));
    const h = Math.max(2, Math.min(H, 2 + Math.round((H - 2) * t)));
    const x = Math.floor((W - w) / 2);
    const y = Math.floor((H - h) / 2);
    const rows = [g.tl + rep(g.h, w - 2) + g.tr];
    for (let i = 0; i < h - 2; i++) rows.push(g.v + rep(' ', w - 2) + g.v);
    rows.push(g.bl + rep(g.h, w - 2) + g.br);
    return { x, y, w, h, rows };
  }

  // ── Phase 2: bar ──────────────────────────────────────────────────────
  // Returns the drawn track as a string of exactly `cols` cells.
  function layoutBar(o = {}) {
    const cols = Math.max(1, o.cols | 0 || 20);
    const full = o.full || '█';
    const empty = o.empty || '░';
    const max = o.max > 0 ? o.max : 1;
    const f = Math.min(Math.max((o.value || 0) / max, 0), 1);
    if (o.fine) {
      const e = Math.round(f * cols * 8);
      const whole = Math.floor(e / 8);
      const part = EIGHTHS[e % 8];
      return rep(full, whole) + part + rep(empty, cols - whole - (part ? 1 : 0));
    }
    const whole = Math.round(f * cols);
    return rep(full, whole) + rep(empty, cols - whole);
  }

  // Indeterminate bar: a block of `size` cells that steps one cell per frame
  // and bounces between the ends. frame = null → stands still in the middle.
  function busyBar(o = {}) {
    const cols = Math.max(1, o.cols | 0 || 20);
    const size = Math.min(Math.max(1, o.size | 0 || 3), cols);
    const span = cols - size;
    let pos;
    if (o.frame == null || span === 0) pos = Math.floor(span / 2);
    else {
      const p = o.frame % (span * 2);
      pos = p <= span ? p : span * 2 - p;
    }
    return rep(o.empty || '░', pos) + rep(o.full || '█', size) + rep(o.empty || '░', span - pos);
  }

  const percent = (v, max) => {
    const p = Math.round(Math.min(Math.max((v || 0) / (max > 0 ? max : 1), 0), 1) * 100);
    return (' ' + p + '%').padStart(5, ' ');
  };

  // ── Phase 2: spark ────────────────────────────────────────────────────
  function parseValues(s) {
    return (String(s || '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
  }
  function layoutSpark(values, o = {}) {
    let v = values.filter((x) => Number.isFinite(x));
    if (o.cols > 0 && v.length > o.cols) v = v.slice(-o.cols);
    if (!v.length) return '';
    const lo = Number.isFinite(o.min) ? o.min : Math.min(...v);
    const hi = Number.isFinite(o.max) ? o.max : Math.max(...v);
    if (hi === lo) return rep(SPARK[3], v.length);
    return v.map((x) => SPARK[Math.round((Math.min(Math.max(x, lo), hi) - lo) / (hi - lo) * 7)]).join('');
  }

  // ── Phase 2: spin ─────────────────────────────────────────────────────
  function spinFrame(set, frame) {
    const f = cps(SPINNERS[set] || set || SPINNERS.braille);
    return f[frame == null ? 0 : ((frame % f.length) + f.length) % f.length];
  }

  // ── Phase 3: controls (pure parts) ────────────────────────────────────
  const buttonText = (label) => '[ ' + label + ' ]';
  // index (in cells) of the key letter in a label, case-insensitive; -1 if none
  function keyIndex(label, key) {
    if (!key) return -1;
    const k = key.toLowerCase();
    return cps(label).findIndex((c) => c.toLowerCase() === k);
  }
  function markText(kind, checked, mixed) {
    if (kind === 'radio') return checked ? '(•)' : '( )';
    return mixed ? '[-]' : checked ? '[x]' : '[ ]';
  }
  const fieldText = (cols) => '[' + rep(' ', cols) + ']';

  // ── source → lines of runs ────────────────────────────────────────────
  // A run is {t: text, w: wrapper clone or null, widget?: true}.
  function sourceLines(frag) {
    const lines = [[]];
    const push = (text, w) => {
      text.replace(/\t/g, '    ').split('\n').forEach((p, i) => {
        if (i) lines.push([]);
        if (p) lines[lines.length - 1].push({ t: p, w });
      });
    };
    for (const n of frag.childNodes) {
      if (n.nodeType === 3) push(n.data, null);
      else if (n.nodeType === 1) {
        const live = SLOTS.get(n);
        if (live) { lines[lines.length - 1].push({ t: WIDGETS[live.dataset.tui].text(live), w: live, widget: true, live: true }); continue; }
        const kind = n.dataset && WIDGETS[n.dataset.tui];
        if (kind) lines[lines.length - 1].push({ t: kind.text(n), w: n.cloneNode(true), widget: true });
        else push(n.textContent, n.cloneNode(false));
      }
    }
    if (lines.length && !lines[0].length) lines.shift();
    if (lines.length && !lines[lines.length - 1].length) lines.pop();
    return dedent(lines);
  }

  // remove indentation common to every non-empty line
  function dedent(lines) {
    let min = Infinity;
    for (const l of lines) {
      if (!l.length) continue;
      const first = l[0];
      const m = first.w ? 0 : first.t.match(/^ */)[0].length;
      if (m === first.t.length && l.length === 1) continue; // blank line
      min = Math.min(min, m);
    }
    if (!min || min === Infinity) return lines;
    return lines.map((l) => (l.length && !l[0].w ? [{ t: l[0].t.slice(min), w: null }, ...l.slice(1)] : l));
  }

  // ── Phase 0: cell measurement ─────────────────────────────────────────
  const CELLS = new Map();
  // glyphs that are laid out as text and must be one cell (spinner glyphs
  // are not here: they sit in a 1ch box, so any font will do for them)
  const PROBE = ['─', '│', '█', '═', '▏', '▁', '░', '•', '■'];
  function measure(el) {
    const cs = getComputedStyle(el);
    const font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
    const key = font + '|' + cs.lineHeight + '|' + cs.letterSpacing;
    if (CELLS.has(key)) return CELLS.get(key);
    const p = document.createElement('span');
    p.setAttribute('aria-hidden', 'true');
    p.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;white-space:pre;display:inline-block;font-kerning:none;font-variant-ligatures:none';
    for (const prop of ['fontStyle', 'fontWeight', 'fontSize', 'fontFamily', 'lineHeight', 'letterSpacing']) p.style[prop] = cs[prop];
    document.body.appendChild(p);
    const run = (s) => { p.textContent = s.repeat(100); return p.getBoundingClientRect().width / 100; };
    const w = run('M');
    const off = PROBE.filter((c) => Math.abs(run(c) - w) > w * 0.01);
    p.textContent = 'M';
    const h = p.getBoundingClientRect().height;
    p.remove();
    const cell = { w, h, ok: off.length === 0, off };
    if (!cell.ok) console.warn('[cellframe] these glyphs are not one cell wide in', cs.fontFamily, '→', off.join(' '));
    CELLS.set(key, cell);
    return cell;
  }

  // ── motion: one shared clock ──────────────────────────────────────────
  const LIVE = new Set();
  let clock = 0;
  const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frameOf = (el) => (still() ? null : Math.floor(performance.now() / (int(el.dataset.rate) || 100)));
  function wake(el) {
    LIVE.add(el);
    if (!clock && !still()) clock = setInterval(tick, 40);
  }
  function tick() {
    if (typeof document !== 'undefined' && document.hidden) return;
    for (const el of LIVE) {
      if (!el.isConnected || !WIDGETS[el.dataset.tui] || !WIDGETS[el.dataset.tui].moves(el)) { LIVE.delete(el); continue; }
      render(el);
    }
    if (!LIVE.size) { clearInterval(clock); clock = 0; }
  }

  // ── rendering ─────────────────────────────────────────────────────────
  const SOURCE = new WeakMap(); // el → DocumentFragment (the words)
  const STATE = new WeakMap();  // el → signature of the last draw

  function int(v) { const n = parseInt(v, 10); return Number.isFinite(n) ? n : undefined; }
  function num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : undefined; }
  const flag = (el, a) => el.hasAttribute(a) && el.getAttribute(a) !== 'false';
  const sourceText = (el) => (SOURCE.has(el) ? SOURCE.get(el).textContent : el.textContent);

  function fillCols(el, cell) {
    const cs = getComputedStyle(el);
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    return Math.max(Math.floor((inner + 0.01) / cell.w), 2);
  }

  function node(s) {
    if (s.k === 'text') {
      if (s.live) { render(s.w); return s.w; }
      if (s.widget) { const c = s.w.cloneNode(true); render(c); return c; }
      if (!s.w) {
        if (!s.head) return document.createTextNode(s.t);
        const th = document.createElement('span');
        th.className = 'cf-th';
        th.textContent = s.t;
        return th;
      }
      const n = s.w.cloneNode(false);
      n.textContent = s.t;
      if (s.head) n.classList.add('cf-th');
      return n;
    }
    const n = document.createElement('span');
    n.className = 'cf-' + s.k;
    if (s.k === 'edge') n.setAttribute('aria-hidden', 'true');
    n.textContent = s.t;
    return n;
  }
  function draw(rows) {
    const out = document.createDocumentFragment();
    rows.forEach((row, i) => {
      if (i) out.appendChild(document.createTextNode('\n'));
      for (const s of row) out.appendChild(node(s));
    });
    return out;
  }
  function hidden(text, cls) {
    const s = document.createElement('span');
    s.className = cls;
    s.setAttribute('aria-hidden', 'true');
    s.textContent = text;
    return s;
  }
  // the track, split into filled and empty runs so a theme can colour them
  function trackNode(s, empty) {
    const t = document.createElement('span');
    t.className = 'cf-track';
    t.setAttribute('aria-hidden', 'true');
    let run = '';
    let kind = null;
    const flush = () => { if (run) { const r = document.createElement('span'); r.className = kind; r.textContent = run; t.appendChild(r); } run = ''; };
    for (const c of cps(s)) {
      const k = c === empty ? 'cf-empty' : 'cf-fill';
      if (k !== kind) { flush(); kind = k; }
      run += c;
    }
    flush();
    return t;
  }
  function sr(text) {
    const s = document.createElement('span');
    s.className = 'cf-sr';
    s.textContent = text;
    return s;
  }

  function blockCols(el, cell) {
    return el.dataset.cols === 'fill' ? fillCols(el, cell) : int(el.dataset.cols);
  }

  function drawBox(el) {
    const d = el.dataset;
    const cols = blockCols(el, measureInto(el));
    const rows = layoutBox(sourceLines(SOURCE.get(el)), {
      weight: d.weight, title: d.title, titleAlign: d.titleAlign,
      foot: d.foot, footAlign: d.footAlign, cols, rows: int(d.rows), pad: int(d.pad),
    });
    return { out: draw(rows), sig: cols };
  }

  // The drawn grid is hidden from screen readers; a real <table> with the
  // same words sits beside it, visually hidden.
  function drawTable(el) {
    const d = el.dataset;
    const cols = blockCols(el, measureInto(el));
    const { rows, data, header } = layoutTable(sourceLines(SOURCE.get(el)), {
      weight: d.weight, title: d.title, titleAlign: d.titleAlign, foot: d.foot, footAlign: d.footAlign,
      cols, align: d.align, header: d.header !== '0' && d.header !== 'false', pad: int(d.pad),
    });
    const out = document.createDocumentFragment();
    const pic = document.createElement('span');
    pic.className = 'cf-draw';
    pic.setAttribute('aria-hidden', 'true');
    pic.appendChild(draw(rows));
    out.appendChild(pic);

    const t = document.createElement('table');
    t.className = 'cf-sr';
    if (d.title) t.createCaption().textContent = d.title;
    const say = (cell) => cell.map((r) => (r.widget ? WIDGETS[r.w.dataset.tui].say(r.w) : r.t)).join('');
    data.forEach((r, i) => {
      const head = header && i === 0;
      const tr = (head ? t.createTHead() : t.tBodies[0] || t.createTBody()).insertRow();
      for (const cell of r) {
        const c = document.createElement(head ? 'th' : 'td');
        c.textContent = say(cell);
        tr.appendChild(c);
      }
    });
    out.appendChild(t);
    return { out, sig: cols };
  }

  function measureInto(el) {
    const cell = measure(el);
    el.style.setProperty('--cf-cw', cell.w + 'px');
    el.style.setProperty('--cf-ch', cell.h + 'px');
    return cell;
  }

  // ── inline widgets: bar, spark, spin ──────────────────────────────────
  // text(el): the drawn cells as a string (used by box and table to count
  // width); say(el): what a screen reader gets; moves(el): needs the clock.
  const barOpts = (el) => {
    const d = el.dataset;
    return { cols: int(d.cols) || 20, value: num(d.value), max: num(d.max), fine: flag(el, 'data-fine'),
      full: d.full, empty: d.empty, size: int(d.size) };
  };
  const isBusy = (el) => el.dataset.value === 'busy';
  const WIDGETS = {
    bar: {
      moves: isBusy,
      track(el, frame) {
        const o = barOpts(el);
        return isBusy(el) ? busyBar({ ...o, frame }) : layoutBar(o);
      },
      tail(el) {
        const o = barOpts(el);
        return !isBusy(el) && flag(el, 'data-percent') ? percent(o.value, o.max) : '';
      },
      text(el) { return this.track(el, null) + this.tail(el); },
      say(el) {
        if (isBusy(el)) return (el.dataset.label || 'busy');
        const o = barOpts(el);
        return percent(o.value, o.max).trim();
      },
      draw(el, frame) {
        const o = barOpts(el);
        el.setAttribute('role', 'progressbar');
        if (el.dataset.label) el.setAttribute('aria-label', el.dataset.label);
        if (isBusy(el)) {
          el.setAttribute('aria-busy', 'true');
          el.removeAttribute('aria-valuenow');
        } else {
          el.removeAttribute('aria-busy');
          el.setAttribute('aria-valuemin', '0');
          el.setAttribute('aria-valuemax', String(o.max > 0 ? o.max : 1));
          el.setAttribute('aria-valuenow', String(o.value || 0));
        }
        const f = document.createDocumentFragment();
        f.appendChild(trackNode(this.track(el, frame), o.empty || '░'));
        const tail = this.tail(el);
        if (tail) f.appendChild(hidden(tail, 'cf-pct'));
        return f;
      },
    },
    spark: {
      moves: () => false,
      values(el) { return parseValues(el.dataset.values != null ? el.dataset.values : sourceText(el)); },
      text(el) { return layoutSpark(this.values(el), { cols: int(el.dataset.cols), min: num(el.dataset.min), max: num(el.dataset.max) }); },
      say(el) { return (el.dataset.label ? el.dataset.label + ': ' : '') + this.values(el).join(', '); },
      draw(el) {
        const f = document.createDocumentFragment();
        f.appendChild(hidden(this.text(el), 'cf-spark'));
        f.appendChild(sr(this.say(el)));
        return f;
      },
    },
    spin: {
      moves: () => true,
      text(el) { return spinFrame(el.dataset.frames, null) + (el.dataset.label ? ' ' + el.dataset.label : ''); },
      say(el) { return el.dataset.label || ''; },
      draw(el, frame) {
        const f = document.createDocumentFragment();
        f.appendChild(hidden(spinFrame(el.dataset.frames, frame), 'cf-spin'));
        if (el.dataset.label) f.appendChild(document.createTextNode(' ' + el.dataset.label));
        return f;
      },
    },
  };

  // Controls are live: the real element is drawn in place (never a copy), so
  // its listeners, focus and value survive every redraw.
  const INPUTS = new WeakMap(); // control → its real <input>
  function keyed(f, label, key) {
    const i = keyIndex(label, key);
    const c = cps(label);
    if (i < 0) { f.appendChild(document.createTextNode(label)); return; }
    if (i) f.appendChild(document.createTextNode(c.slice(0, i).join('')));
    const k = document.createElement('span');
    k.className = 'cf-key';
    k.textContent = c[i];
    f.appendChild(k);
    if (i < c.length - 1) f.appendChild(document.createTextNode(c.slice(i + 1).join('')));
  }
  const labelOf = (el) => sourceText(el).replace(/\s+/g, ' ').trim();
  const shortcut = (target, key) => { if (key) target.setAttribute('aria-keyshortcuts', 'Alt+' + key.toUpperCase()); };
  function inputOf(el, make) {
    let i = INPUTS.get(el);
    if (!i) {
      const src = SOURCE.get(el) || el;
      i = src.querySelector('input, textarea');
      if (!i && make) { i = document.createElement('input'); i.type = make; }
      if (i) INPUTS.set(el, i);
    }
    return i;
  }
  const CHECK = {
    live: true,
    moves: () => false,
    mark(el) {
      const i = inputOf(el, el.dataset.tui === 'radio' ? 'radio' : 'checkbox');
      return markText(el.dataset.tui, i.checked, i.indeterminate);
    },
    text(el) { return this.mark(el) + ' ' + labelOf(el); },
    sig(el) { return this.mark(el) + labelOf(el); },
    say(el) { return labelOf(el); },
    draw(el) {
      const i = inputOf(el, el.dataset.tui === 'radio' ? 'radio' : 'checkbox');
      i.classList.add('cf-sr');
      if (!i.id && el.tagName !== 'LABEL') { i.setAttribute('aria-label', labelOf(el)); el.addEventListener('click', clickThrough); }
      shortcut(i, el.dataset.hotkey);
      const f = document.createDocumentFragment();
      f.appendChild(i);
      f.appendChild(hidden(this.mark(el), 'cf-mark'));
      f.appendChild(document.createTextNode(' '));
      keyed(f, labelOf(el), el.dataset.hotkey);
      return { f, sig: this.mark(el) };
    },
  };
  function clickThrough(e) {
    const i = INPUTS.get(e.currentTarget);
    if (i && e.target !== i) i.click();
  }

  Object.assign(WIDGETS, {
    button: {
      live: true,
      moves: () => false,
      text(el) { return buttonText(labelOf(el)); },
      sig(el) { return labelOf(el); },
      say(el) { return labelOf(el); },
      draw(el) {
        if (el.tagName === 'BUTTON' && !el.hasAttribute('type')) el.setAttribute('type', 'button');
        if (el.tagName !== 'BUTTON') {
          if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
          if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
        }
        shortcut(el, el.dataset.hotkey);
        const f = document.createDocumentFragment();
        f.appendChild(hidden('[ ', 'cf-br'));
        keyed(f, labelOf(el), el.dataset.hotkey);
        f.appendChild(hidden(' ]', 'cf-br'));
        return { f, sig: labelOf(el) };
      },
    },
    check: CHECK,
    radio: CHECK,
    input: {
      live: true,
      moves: () => false,
      cols(el) { return Math.max(1, int(el.dataset.cols) || 12); },
      text(el) { return fieldText(this.cols(el)); },
      sig(el) { return this.cols(el); },
      say(el) { const i = inputOf(el, 'text'); return el.dataset.label || (i && i.value) || ''; },
      draw(el) {
        const i = inputOf(el, 'text');
        i.classList.add('cf-field');
        i.style.width = this.cols(el) + 'ch';
        if (el.dataset.label && !i.hasAttribute('aria-label')) i.setAttribute('aria-label', el.dataset.label);
        shortcut(i, el.dataset.hotkey);
        const f = document.createDocumentFragment();
        f.appendChild(hidden('[', 'cf-br'));
        f.appendChild(i);
        f.appendChild(hidden(']', 'cf-br'));
        return { f, sig: this.cols(el) };
      },
    },
  });

  function widgetSig(el) {
    const w = WIDGETS[el.dataset.tui];
    if (w.moves(el)) { wake(el); return 'f' + frameOf(el); }
    return w.live ? String(w.sig(el)) : '';
  }

  function drawWidget(el) {
    const w = WIDGETS[el.dataset.tui];
    const moving = w.moves(el);
    const frame = moving ? frameOf(el) : null;
    el.classList.add('cf-w');
    if (w.live) { const { f, sig } = w.draw(el); return { out: f, sig }; }
    return { out: w.draw(el, frame), sig: frame };
  }

  // ── Phase 4: window (DOM) ─────────────────────────────────────────────
  const DIMS = new WeakMap();    // window → {cols, rows} of the last drawing
  const CLOSERS = new WeakMap(); // window → its close <button>
  const ANIM = new WeakMap();    // window → running burst (promise)
  const RETURN = new WeakMap();  // window → element focused before it opened
  let topZ = 10;

  function closer(win) {
    let b = CLOSERS.get(win);
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'cf-close';
      b.setAttribute('aria-label', 'Close ' + (win.dataset.title || 'window'));
      b.textContent = '■';
      b.addEventListener('click', () => close(win));
      CLOSERS.set(win, b);
    }
    return b;
  }

  function drawWindow(el) {
    const d = el.dataset;
    const cols = blockCols(el, measureInto(el));
    const rows = layoutWindow(sourceLines(SOURCE.get(el)), {
      weight: d.weight, title: d.title, titleAlign: d.titleAlign, foot: d.foot, footAlign: d.footAlign,
      cols, rows: int(d.rows), pad: int(d.pad), close: flag(el, 'data-close'),
    });
    for (const row of rows) {
      const i = row.findIndex((s) => s.k === 'close');
      if (i >= 0) row[i] = { k: 'text', t: '■', w: closer(el), live: true, widget: true };
    }
    DIMS.set(el, { cols: width(rows[0].map((s) => s.t).join('')), rows: rows.length });
    el.setAttribute('role', 'dialog');
    if (d.title) el.setAttribute('aria-label', d.title);
    if (flag(el, 'data-modal')) el.setAttribute('aria-modal', 'true'); else el.removeAttribute('aria-modal');
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    return { out: draw(rows), sig: cols };
  }

  // Place a window on its container's cell grid: data-x / data-y in cells,
  // or "center". The container must be positioned (position: relative).
  function place(el) {
    const d = el.dataset;
    if (d.x == null && d.y == null) return;
    const cell = measure(el);
    const dim = DIMS.get(el);
    const box = el.offsetParent || el.parentElement;
    const pcols = box ? Math.floor(box.clientWidth / cell.w) : 80;
    const prows = box ? Math.floor(box.clientHeight / cell.h) : 25;
    const at = (v, free) => (v === 'center' ? Math.max(0, Math.floor(free / 2)) : Math.max(0, int(v) || 0));
    el.style.position = 'absolute';
    el.style.left = at(d.x, pcols - dim.cols) * cell.w + 'px';
    el.style.top = at(d.y, prows - dim.rows) * cell.h + 'px';
  }

  function front(win) {
    if (win.style.position !== 'absolute') return;
    if (+win.style.zIndex === topZ) return;
    win.style.zIndex = String(++topZ);
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Draw the burst frames inside the window, which stays its full size but
  // hidden; each frame is a small <pre> of whole cells. Fixed step time,
  // linear growth, no easing. Reduced motion: no frames at all.
  async function burst(win, opening) {
    const dim = DIMS.get(win);
    if (still() || !dim) return;
    const n = Math.max(1, int(win.dataset.steps) || 6);
    const ms = Math.max(0, int(win.dataset.step) || 32);
    const cell = measure(win);
    const cs = getComputedStyle(win);
    const pre = document.createElement('pre');
    pre.className = 'cf-burst';
    pre.setAttribute('aria-hidden', 'true');
    win.classList.add('cf-bursting');
    win.appendChild(pre);
    const ks = [];
    for (let k = 1; k < n; k++) ks.push(k);
    if (!opening) ks.reverse();
    try {
      for (const k of ks) {
        const f = burstFrame(dim.cols, dim.rows, k, n, win.dataset.weight || 'double');
        pre.textContent = f.rows.join('\n');
        pre.style.left = parseFloat(cs.paddingLeft) + f.x * cell.w + 'px';
        pre.style.top = parseFloat(cs.paddingTop) + f.y * cell.h + 'px';
        await wait(ms);
      }
    } finally {
      pre.remove();
      win.classList.remove('cf-bursting');
    }
  }

  function focusables(win) {
    return [...win.querySelectorAll('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])')]
      .filter((n) => !n.disabled && !n.closest('[hidden]') && n.getClientRects().length > 0 && !n.classList.contains('cf-burst'));
  }

  async function open(win, from) {
    if (!win || ANIM.has(win)) return;
    const run = (async () => {
      RETURN.set(win, from || document.activeElement);
      win.hidden = false;
      render(win, true);
      front(win);
      await burst(win, true);
    })();
    ANIM.set(win, run);
    try { await run; } finally { ANIM.delete(win); }
    render(win, true);
    const first = win.querySelector('[data-tui="button"][data-default]') || focusables(win).find((n) => !n.classList.contains('cf-close')) || win;
    first.focus({ preventScroll: true });
    win.dispatchEvent(new CustomEvent('cf-open', { bubbles: true }));
  }

  async function close(win) {
    if (!win || win.hidden || ANIM.has(win)) return;
    const run = burst(win, false);
    ANIM.set(win, run);
    try { await run; } finally { ANIM.delete(win); }
    win.hidden = true;
    const back = RETURN.get(win);
    if (back && back.isConnected && typeof back.focus === 'function') back.focus({ preventScroll: true });
    win.dispatchEvent(new CustomEvent('cf-close', { bubbles: true }));
  }

  function onClick(e) {
    const t = e.target.closest && e.target.closest('[data-tui-open], [data-tui-close]');
    if (!t) return;
    if (t.hasAttribute('data-tui-open')) { e.preventDefault(); open(document.getElementById(t.getAttribute('data-tui-open')), t); return; }
    const id = t.getAttribute('data-tui-close');
    const win = id ? document.getElementById(id) : t.closest('[data-tui="window"]');
    e.preventDefault();
    close(win);
  }
  function onFront(e) {
    const win = e.target.closest && e.target.closest('[data-tui="window"]');
    if (win) front(win);
  }

  const BLOCKS = { box: drawBox, table: drawTable, window: drawWindow };

  // Swap each live control in a block's source for a placeholder that points
  // at the real element; the block draws the element itself in its place.
  const SLOTS = new WeakMap(); // placeholder → control
  function slot(frag) {
    const live = [...frag.querySelectorAll('[data-tui]')].filter((n) => WIDGETS[n.dataset.tui] && WIDGETS[n.dataset.tui].live);
    for (const n of live) {
      const p = document.createElement('cf-slot');
      SLOTS.set(p, n);
      n.replaceWith(p);
    }
  }

  function render(el, force) {
    const kind = el.dataset && el.dataset.tui;
    const block = BLOCKS[kind];
    if (!block && !WIDGETS[kind]) return;
    if (!SOURCE.has(el)) {
      const f = document.createDocumentFragment();
      while (el.firstChild) f.appendChild(el.firstChild);
      if (block) slot(f);
      SOURCE.set(el, f);
      if (block && ro) ro.observe(el);
    }
    if (block && !el.isConnected) return; // blocks need layout to measure
    if (ANIM.has(el) && !force) return;   // a window mid-burst redraws at the end
    // decide before drawing: drawing moves live controls, so never draw
    // a picture that will be thrown away
    const sig = block ? blockCols(el, measure(el)) + '|' + measure(el).w : widgetSig(el);
    const key = sig + '|' + attrs(el);
    if (!force && STATE.get(el) === key) return;
    // drawing moves live controls out and back in, which drops focus: note
    // it (and the caret) before drawing, put it back after
    const a = typeof document !== 'undefined' ? document.activeElement : null;
    const keep = a && a !== el && el.contains(a) ? a : null;
    let sel = null;
    try { if (keep && keep.selectionStart != null) sel = [keep.selectionStart, keep.selectionEnd]; } catch (_) { /* not a text field */ }
    const { out } = block ? block(el) : drawWidget(el);
    STATE.set(el, key);
    el.replaceChildren(out);
    if (keep && keep.isConnected && document.activeElement !== keep) {
      keep.focus({ preventScroll: true });
      if (sel) try { keep.setSelectionRange(sel[0], sel[1]); } catch (_) { /* ignore */ }
    }
    if (block) el.classList.add('tui');
    if (block === drawWindow) place(el);
  }

  const WATCH = ['data-tui', 'data-weight', 'data-title', 'data-title-align', 'data-foot',
    'data-foot-align', 'data-cols', 'data-rows', 'data-pad', 'data-cf-theme', 'data-align',
    'data-header', 'data-value', 'data-max', 'data-fine', 'data-percent', 'data-full',
    'data-empty', 'data-size', 'data-values', 'data-min', 'data-label', 'data-frames', 'data-rate',
    'data-hotkey', 'data-keys', 'data-default', 'data-cancel', 'disabled',
    'data-x', 'data-y', 'data-close', 'data-modal', 'data-shadow'];
  const attrs = (el) => WATCH.map((a) => el.getAttribute(a)).join('|');

  // replace an element's words, then redraw
  function set(el, content) {
    const f = document.createDocumentFragment();
    if (typeof content === 'string') f.appendChild(document.createTextNode(content));
    else if (content) f.appendChild(content);
    SOURCE.set(el, f);
    render(el, true);
  }

  // A widget inside a box or table is part of that block's source: when its
  // attributes change, redraw the block, since its width may change.
  function owner(el) {
    for (let p = el.parentElement; p; p = p.parentElement) if (BLOCKS[p.dataset && p.dataset.tui]) return p;
    return null;
  }

  function scan(n, force) {
    if (!n || n.nodeType !== 1) return;
    if (n.matches('[data-tui]')) render(n, force);
    // a block takes its children into its source as it draws; skip those
    n.querySelectorAll('[data-tui]').forEach((el) => { if (el.isConnected) render(el, force); });
  }

  function refresh() { CELLS.clear(); scan(document.body, true); }

  let ro = null;
  let mo = null;
  function boot() {
    const start = () => {
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver((entries) => { for (const e of entries) render(e.target); });
      }
      scan(document.body);
      mo = new MutationObserver((list) => {
        for (const m of list) {
          if (m.type === 'attributes') {
            const t = m.target;
            const host = WIDGETS[t.dataset && t.dataset.tui] && owner(t);
            if (host) syncWidget(host, t);
            else scan(t, true);
            continue;
          }
          for (const n of m.addedNodes) scan(n);
        }
      });
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: WATCH });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
      document.addEventListener('change', onChange);
      document.addEventListener('keydown', onKey);
      document.addEventListener('click', onClick);
      document.addEventListener('pointerdown', onFront, true);
      document.addEventListener('focusin', onFront);
      if (typeof matchMedia === 'function') {
        const q = matchMedia('(prefers-reduced-motion: reduce)');
        const again = () => { if (q.matches && clock) { clearInterval(clock); clock = 0; } refresh(); };
        if (q.addEventListener) q.addEventListener('change', again);
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }

  // ── Phase 3: checks redraw on change; radios redraw their whole group ───
  function controlOf(input) {
    for (const c of document.querySelectorAll('[data-tui="check"], [data-tui="radio"]')) if (INPUTS.get(c) === input) return c;
    return null;
  }
  function onChange(e) {
    const t = e.target;
    if (!t || t.tagName !== 'INPUT') return;
    if (t.type === 'radio' && t.name) {
      document.querySelectorAll('[data-tui="radio"]').forEach((c) => { const i = INPUTS.get(c); if (i && i.name === t.name) render(c); });
    } else {
      const c = controlOf(t);
      if (c) render(c);
    }
  }

  // ── Phase 3: keyboard ─────────────────────────────────────────────────
  // Alt+letter (by physical key, so it works with macOS Option too) presses
  // the control with that data-hotkey, in the focused block first. Inside a
  // block, the bare letter does the same unless you are typing. Arrows move
  // between buttons, Enter in a field presses data-default, Esc data-cancel.
  const CONTROLS = '[data-tui="button"], [data-tui="check"], [data-tui="radio"], [data-tui="input"]';
  const usable = (c) => !c.matches('[disabled], [aria-disabled="true"]') && !(INPUTS.get(c) && INPUTS.get(c).disabled) && c.getClientRects().length > 0;
  function findKey(scope, k) {
    return [...scope.querySelectorAll(CONTROLS)].find((c) => c.dataset.hotkey && c.dataset.hotkey.toLowerCase() === k && usable(c)) || null;
  }
  function press(c) {
    const i = INPUTS.get(c);
    if (c.dataset.tui === 'input') { i.focus(); return; }
    if (i) { i.focus(); i.click(); return; }
    c.focus();
    c.click();
  }
  function onKey(e) {
    const t = e.target;
    if (!t || !t.closest) return;
    const block = t.closest('[data-tui="box"], [data-tui="table"], [data-tui="window"]');
    const win = t.closest('[data-tui="window"]');
    if (win && e.key === 'Tab' && flag(win, 'data-modal')) {
      const all = focusables(win);
      if (all.length) {
        const i = all.indexOf(t);
        const next = e.shiftKey ? (i <= 0 ? all[all.length - 1] : all[i - 1]) : (i === all.length - 1 || i < 0 ? all[0] : all[i + 1]);
        e.preventDefault();
        next.focus();
      }
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^(Key[A-Z]|Digit\d)$/.test(e.code)) {
      const k = e.code.slice(-1).toLowerCase();
      const c = (block && findKey(block, k)) || findKey(document, k);
      if (c) { e.preventDefault(); press(c); }
      return;
    }
    if (!block || e.ctrlKey || e.metaKey || e.altKey) return;
    // data-keys="alt" on a block (or an ancestor): the page owns the keyboard,
    // so only Alt+letter works there; no bare letters, arrows, Enter or Esc
    if (t.closest('[data-keys="alt"]')) return;
    const typing = t.matches('textarea, [contenteditable], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])');
    const btn = t.closest('[data-tui="button"]');
    if (!typing && e.key.length === 1 && e.key !== ' ') {
      const c = findKey(block, e.key.toLowerCase());
      if (c) { e.preventDefault(); press(c); }
      return;
    }
    if (btn && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
      const all = [...block.querySelectorAll('[data-tui="button"]')].filter(usable);
      const i = all.indexOf(btn);
      const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const next = all[(i + step + all.length) % all.length];
      if (next) { e.preventDefault(); next.focus(); }
      return;
    }
    if (btn && btn.tagName !== 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); btn.click(); return; }
    if (e.key === 'Enter' && typing && t.tagName !== 'TEXTAREA') {
      const d = block.querySelector('[data-tui="button"][data-default]');
      if (d && usable(d)) { e.preventDefault(); d.click(); }
      return;
    }
    if (e.key === 'Escape') {
      const c = block.querySelector('[data-tui="button"][data-cancel]');
      if (c && usable(c)) { e.preventDefault(); c.click(); return; }
      if (win && win.dataset.esc !== 'false') { e.preventDefault(); close(win); }
    }
  }

  // A drawn widget inside a block is a copy of one in the block's source.
  // Copy the changed attributes back to the source widget at the same index,
  // then redraw the block.
  function syncWidget(host, w) {
    if (WIDGETS[w.dataset.tui].live) { render(host, true); return; }
    const drawn = [...host.querySelectorAll('[data-tui]')];
    const src = [...SOURCE.get(host).querySelectorAll('[data-tui]')];
    const i = drawn.indexOf(w);
    if (i < 0 || !src[i]) return;
    for (const a of WATCH) {
      if (w.hasAttribute(a)) src[i].setAttribute(a, w.getAttribute(a));
      else src[i].removeAttribute(a);
    }
    render(host, true);
  }

  return {
    WEIGHTS, SPINNERS, layoutBox, layoutTable, layoutBar, busyBar, layoutSpark, spinFrame,
    parseValues, sourceLines, measure, render, set, refresh, boot, width, fit,
    buttonText, keyIndex, markText, fieldText, lineAlign,
    layoutWindow, burstFrame, open, close,
  };
});
