# BURN-IN

**Megacorp ident terminal.** Drop in any mark and BURN-IN rebuilds it as the ident of an 1980s cyberpunk megacorporation, glowing on a tired tube: phosphor grille, scanlines, misconverged RGB, bloom haze, tracking tears and a cold division name underneath.

Everything runs in the browser. No build step, no uploads, no tracking.

**Live:** <https://saulofilho.github.io/BURN-IN/>

<p align="center">
  <img src="assets/readme/hero.jpg" width="420" alt="A pixel globe glowing phosphor green above the italic wordmark MERIDIAN, three racing stripes and the tagline PLANETARY OBSERVATION NETWORK">
</p>

## Contents

- [What it makes](#what-it-makes)
- [The interface](#the-interface)
- [Run it locally](#run-it-locally)
- [How it works](#how-it-works)
- [Controls](#controls)
- [Tips](#tips)
- [Project layout](#project-layout)
- [Regenerating the images](#regenerating-the-images)
- [Publishing on GitHub Pages](#publishing-on-github-pages)
- [Notes](#notes)

## What it makes

Each ident has four parts:

- a **mark**: your image, reduced to square phosphor pixels;
- a **wordmark**: a heavy italic name with a stepped 3D extrusion;
- **racing stripes**;
- a **tagline** that names a sinister corporate division.

The ⟳ button writes taglines for you from a simple formula: *scale word + domain + Systems/Industries/Network…*

Six palettes come built in, and every colour can be edited.

![Six idents in a 3 × 2 grid: green MERIDIAN globe, blue OCULAR eye, amber HALCYON globe, acid-yellow VIGIL eye with sliced letters, magenta ORBITA globe with outlined letters, white LUMEN eye with six rainbow stripes](assets/readme/palettes.jpg)

There are four layouts: **stack**, **side**, **mark only** and **word only**. They work in five frames: 3:4, 4:5, 1:1, 9:16 and 16:9.

![The same amber HALCYON ident in the four layouts: stacked, side by side, mark only, word only](assets/readme/layouts.jpg)

### Flat layout vs. the tube

The left half shows the ident before the tube pass. The right half shows the same frame after the pass: bloom, haze, convergence error, curvature, grille, scanlines, tracking tears, drips and grain.

![Left: the flat OCULAR ident with clean edges. Right: the same ident with glow, RGB fringes and scanlines](assets/readme/tube.jpg)

At full size (*View 1:1*, or in the exported PNG) you can see the aperture grille, the scanlines and the RGB fringes:

![Close-up of the eye mark at 1:1 showing RGB phosphor triads, dark scanlines and colour fringes](assets/readme/detail.jpg)

## The interface

The preview is on the left. The control panel on the right is split into five numbered sections.
In the corner of the preview, the **tube status** readout shows the source, the pixel grid and the
ink mode it found; it turns red when no ink is found. It is drawn in text cells with
[Cellframe](https://github.com/saulofilho/cellframe), our own TUI kit, in its BURN-IN theme.

![The BURN-IN interface: a black stage with the glowing MERIDIAN ident, and a dark control panel with sliders and segmented buttons](assets/readme/interface.jpg)

## Install it

BURN-IN is an app: install it from the browser menu ("Install", or "Add to Home Screen" on a phone) and it opens in its own window, also without internet. `sw.js` lists the files it keeps; it is generated, and needs a rebuild when a file is added, renamed or removed.

## Run it locally

It is a static site. Any file server works:

```bash
python3 -m http.server 9113
```

Then open <http://localhost:9113>.

It needs a browser with **WebGL2**: any current Chrome, Edge, Firefox or Safari.

## How it works

The pipeline has three stages, each in its own file.

### 1. Source → ink grid (`js/compose.js`, `analyze`)

1. The image is downsampled to the **Pixel grid** size (the longest side, in cells).
2. Each cell becomes **ink** or **paper**. **Auto** picks one of three rules:
   - dark ink on light paper;
   - light ink on dark paper (when the border is mostly dark);
   - the alpha channel (when the image has transparency).
3. The ink is cropped to its bounding box.
4. A flood fill runs from the border to find the cells the ink encloses: the **inside** of the mark. **Seal gaps** first dilates the ink, so small openings don't let the flood leak in, then grows the outside back.

The result is two masks: *line* and *inside*.

### 2. Ident layout (`compose`)

Everything is drawn flat on a black 2D canvas:

- **The mark** is scaled with nearest-neighbour sampling, so the pixels stay square. The inside can be **void**, **solid** or **sliced** (one bar per pixel row, so the stripes line up with the grid).
- **The wordmark** is drawn letter by letter with tracking. It is sheared for the forward lean and given a stepped extrusion in darker shades. Letters can be solid, sliced or outlined.
- **The racing stripes** have a rounded left end, are staggered, and run under the name. They can reach back behind the mark.
- **The tagline** is tracked capitals, with an optional accent slash in front.

Sizes follow the short side of the frame, so every frame keeps the same proportions. A name or tagline that is too long shrinks to fit.

### 3. The tube (`js/crt.js`, WebGL2)

1. **Bloom chain.** The flat frame is copied down to 1/2, 1/8 and 1/32 resolution. Each level is blurred twice with a separable Gaussian.
2. **Final pass.** For every output pixel, in this order:
   - **barrel curvature**;
   - **convergence error**: each colour channel is sampled at a slightly different scale, plus a horizontal **RGB shift**;
   - **tracking tears**: thin bands that smear sideways. They are placed from the seed inside the mark area;
   - **bloom and haze** added from the three blur levels;
   - **burn-in**: channels above 1.0 spill into the others, so hot cores turn white;
   - **aperture grille** (an RGB triad every 3 output pixels) and **scanlines** (every 4 output pixels);
   - **drips**: faint vertical runs, only where glow is nearby;
   - **specks**, **vignette**, a lifted black tinted by the line colour, and **grain**.

The grille and scanlines are defined in output pixels. In the fitted preview they are often too fine to draw. Then they fade to their average brightness instead of making moiré. *View 1:1* and the PNG export show them for real.

## Controls

| Section | Control | What it does |
| --- | --- | --- |
| **01 Source** | Load image / drop / paste | Any image file. Nothing is uploaded. |
| | Globe, Eye | Built-in procedural samples |
| | Ink | Auto, dark-on-light, light-on-dark or alpha |
| | Threshold | Where paper becomes ink |
| | Pixel grid | Grid resolution (longest side, in cells); lower = chunkier |
| | Seal gaps | Closes small gaps before the inside is found |
| | Inside | Void, solid or sliced fill for enclosed areas |
| **02 Ident** | Layout | Stack, side, mark only, word only |
| | Mark size, Name, Face | Mark scale, company name, one of six typefaces |
| | Size, Lean, Tracking, Extrusion | Wordmark size, italic shear, letter spacing, 3D depth |
| | Letters | Solid, sliced or outline |
| | Stripes, Stripe weight, Stripe reach | Count (0–6), thickness, how far they run back |
| | Tagline ⟳ | Edit it, or generate a corporate division |
| | Tagline size, tracking, Align, Accent slash | Tagline typography and the small red slash |
| **03 Palette** | Presets | Phosphor, Electric, Amber, Acid, Magenta, Spectrum |
| | Swatches | Line, inside, letters, extrusion, tagline, accent, six stripe colours |
| **04 Tube** | Bloom, Haze, Glow radius | Near glow, wide glow, blur spread |
| | Convergence, RGB shift, Curvature | Channel misalignment and barrel distortion |
| | Grille, Scanlines | Strength of the phosphor triads and the dark lines |
| | Tracking tears, Tear strength | Number and strength of the sideways smears |
| | Drips, Specks, Grain, Vignette, Burn-in, Gain | Screen dirt and the final exposure |
| | Reroll glitch | New tear, drip and speck positions (or press `R`) |
| **05 Output** | Frame | 3:4 (1536 × 2048), 4:5, 1:1, 9:16, 16:9 |
| | Export PNG | Full-size render |
| | View 1:1 | Shows output pixels at device pixels |

## Tips

- Black-on-white **line art and pixel art** read best. Logos with transparency work with *Ink: Alpha*.
- For photos, lower the **Pixel grid** (60–140) and move the **Threshold** until a clean silhouette appears.
- If the inside of a shape stays dark, raise **Seal gaps**. If two shapes merge, lower it.
- **Sliced** inside plus **Outline** letters gives the "nested outline" 80s look. **Spectrum** with six thin stripes gives the rainbow one.
- Keep one or two tears. More reads as a broken tape rather than a tired tube.

## Project layout

```
index.html            page, share tags, icons
site.webmanifest      install icons
css/site.css          interface
js/app.js             state, control panel (built from a schema), preview, export
js/compose.js         source analysis, inside detection, ident layout, samples
js/crt.js             WebGL2 bloom chain and final tube pass
js/presets.js         palettes and the tagline generator
assets/               favicon, PNG icons, share image (og.jpg), README images
tools/                image generator for the README and share card
vendor/cellframe/     the TUI kit that draws the tube status readout
study/burn_in.py      the first Python prototype of the look
```

## Regenerating the images

The README images, `assets/og.jpg` and the PNG icons are rendered by the site itself. `tools/make-images.js` drives the page through a small `window.BURNIN` hook. A tiny local receiver writes the files into `assets/`.

```bash
python3 -m http.server 9113
```

```bash
python3 tools/capture_server.py
```

Open <http://localhost:9113> and run this in the browser console:

```js
await (await import('./tools/make-images.js')).run()
```

## Publishing on GitHub Pages

1. Push to `main`.
2. In the repository settings, open **Pages**, set the source to *Deploy from a branch*, then choose `main` and `/ (root)`.
3. The site will be at <https://saulofilho.github.io/BURN-IN/>. The share card (`og:image`) and canonical URL already point there.

## Notes

- Use your own marks or invented companies. The tool works on any image, so respect other people's trademarks when you publish.
- Typefaces are in `assets/fonts/`, with their OFL licences: Archivo, Archivo Black, Michroma, Krona One, Russo One, Righteous, Bowlby One and Space Mono.
- The look started as a study of AI-made "cyberpunk corpo" brand idents that circulated in December 2026.
