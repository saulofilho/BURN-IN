// Renders the README images, the share image and the PNG icons.
// 1. python3 -m http.server 9113        (site)
// 2. python3 tools/capture_server.py    (receiver on 127.0.0.1:9114)
// 3. open http://localhost:9113 and run in the console:
//      await (await import('./tools/make-images.js')).run()

const post = async (name, c, type = 'image/jpeg', q = 0.88) => {
  const blob = await new Promise((r) => c.toBlob(r, type, q));
  const res = await fetch(`http://127.0.0.1:9114/${name}`, { method: 'POST', body: blob });
  return res.text();
};

const fit = (src, w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  const s = Math.max(w / src.width, h / src.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, (w - src.width * s) / 2, (h - src.height * s) / 2, src.width * s, src.height * s);
  return c;
};

const sheet = (tiles, cols, tw, th, gap = 6) => {
  const rows = Math.ceil(tiles.length / cols);
  const c = document.createElement('canvas');
  c.width = cols * tw + (cols - 1) * gap;
  c.height = rows * th + (rows - 1) * gap;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  tiles.forEach((t, i) => x.drawImage(fit(t, tw, th), (i % cols) * (tw + gap), Math.floor(i / cols) * (th + gap)));
  return c;
};

const BASE = {
  aspect: '3:4', layout: 'stack', wordStyle: 'solid', fillStyle: 'solid', font: 'Archivo Black',
  seed: 7, smear: 2, stripes: 3, stripeT: 0.085, accent: true, shear: 0.22, tagAlign: 'right',
  markSize: 0.3, wordSize: 0.1,
};
const MERIDIAN = { preset: 'phosphor', sample: 'globe', name: 'MERIDIAN', tagline: 'PLANETARY OBSERVATION NETWORK' };

export async function run() {
  const B = window.BURNIN;
  const out = [];

  await B.set({ ...BASE, ...MERIDIAN });
  out.push(await post('readme/hero.jpg', fit(B.capture(), 900, 1200)));

  const looks = [
    MERIDIAN,
    { preset: 'electric', sample: 'eye', name: 'OCULAR', tagline: 'CIVILIAN NETWORK / SOCIAL DATA SYSTEMS', seed: 21 },
    { preset: 'amber', sample: 'globe', name: 'HALCYON', tagline: 'WORLD DISTRIBUTION GROUP', font: 'Russo One', seed: 33 },
    { preset: 'acid', sample: 'eye', name: 'VIGIL', tagline: 'MUNICIPAL ATTENTION AUTHORITY', wordStyle: 'sliced', font: 'Michroma', seed: 4, accent: false },
    { preset: 'magenta', sample: 'globe', name: 'ORBITA', tagline: 'ORBITAL LEISURE CONSORTIUM', wordStyle: 'outline', font: 'Krona One', seed: 12 },
    { preset: 'spectrum', sample: 'eye', name: 'LUMEN', tagline: 'HUMAN PERFORMANCE SYSTEMS', font: 'Righteous', stripes: 6, stripeT: 0.06, seed: 55 },
  ];
  const tiles = [];
  for (const l of looks) { await B.set({ ...BASE, ...l }); tiles.push(B.capture()); }
  out.push(await post('readme/palettes.jpg', sheet(tiles, 3, 480, 640)));

  const lays = [];
  for (const layout of ['stack', 'side', 'mark', 'word']) {
    await B.set({
      ...BASE, preset: 'amber', sample: 'globe', name: 'HALCYON', tagline: 'WORLD DISTRIBUTION GROUP',
      aspect: '1:1', layout, markSize: layout === 'mark' ? 0.42 : 0.26, seed: 33,
    });
    lays.push(B.capture());
  }
  out.push(await post('readme/layouts.jpg', sheet(lays, 4, 450, 450)));

  await B.set({ ...BASE, preset: 'electric', sample: 'eye', name: 'OCULAR', tagline: 'CIVILIAN NETWORK / SOCIAL DATA SYSTEMS', seed: 21 });
  out.push(await post('readme/tube.jpg', sheet([B.capture(true), B.capture()], 2, 600, 800)));
  {
    const full = B.capture();
    const c = document.createElement('canvas');
    c.width = 900; c.height = 520;
    c.getContext('2d').drawImage(full, 420, 640, 900, 520, 0, 0, 900, 520);
    out.push(await post('readme/detail.jpg', c));
  }

  await B.set({
    ...BASE, preset: 'amber', sample: 'globe', name: 'BURN-IN', tagline: 'MEGACORP IDENT TERMINAL / PHOSPHOR DIVISION',
    aspect: '16:9', layout: 'side', markSize: 0.36, wordSize: 0.13, seed: 33,
  });
  out.push(await post('og.jpg', fit(B.capture(), 1200, 630), 'image/jpeg', 0.9));

  const img = new Image();
  img.src = 'assets/favicon.svg';
  await img.decode();
  for (const s of [32, 180, 192, 512]) {
    const c = document.createElement('canvas');
    c.width = c.height = s;
    c.getContext('2d').drawImage(img, 0, 0, s, s);
    out.push(await post(`icon-${s}.png`, c, 'image/png'));
  }

  await B.set({ ...BASE, ...MERIDIAN });
  return out;
}
