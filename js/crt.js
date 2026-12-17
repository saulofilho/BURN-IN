// Stage 3: the tube. WebGL2 bloom chain + one final pass for barrel, chroma,
// tracking smears, aperture grille, scanlines, drips, specks and grain.

const VS = `#version 300 es
out vec2 v;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const COPY = `#version 300 es
precision highp float;
uniform sampler2D t; in vec2 v; out vec4 o;
void main(){ o = texture(t, v); }`;

const BLUR = `#version 300 es
precision highp float;
uniform sampler2D t; uniform vec2 dir; in vec2 v; out vec4 o;
void main(){
  vec4 s = texture(t, v) * 0.2270270270;
  s += (texture(t, v + dir * 1.3846153846) + texture(t, v - dir * 1.3846153846)) * 0.3162162162;
  s += (texture(t, v + dir * 3.2307692308) + texture(t, v - dir * 3.2307692308)) * 0.0702702703;
  o = s;
}`;

const FINAL = `#version 300 es
precision highp float;
uniform sampler2D S, B1, B2, B3;
uniform vec2 res;
uniform float pscale, bloom, bloomWide, chroma, shift, barrel, grille, scan;
uniform float noise, vig, hot, drips, specks, seed, gain;
uniform vec4 bands[4];
uniform int nBands;
uniform vec3 base;
in vec2 v; out vec4 o;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

vec2 warp(vec2 uv, float k){
  vec2 p = uv * 2.0 - 1.0;
  p *= (1.0 + barrel * dot(p, p)) * k;
  return p * 0.5 + 0.5;
}

float inside(vec2 u){ return step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0); }

float scene(vec2 u, int c){
  float s = texture(S, u)[c];
  float b = texture(B1, u)[c] * bloom + texture(B2, u)[c] * bloom * 0.6 + texture(B3, u)[c] * bloomWide;
  return (s + b) * inside(u);
}

void main(){
  vec2 uv = v;
  float yy = 1.0 - uv.y;
  float amt = 0.0, off = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= nBands) break;
    vec4 b = bands[i];
    if (yy >= b.x && yy <= b.x + b.y) { amt = b.w; off = b.z; }
  }

  float ks[3] = float[](1.0 + chroma, 1.0, 1.0 - chroma);
  float sh[3] = float[](-shift, 0.0, shift);
  vec3 col;
  for (int c = 0; c < 3; c++) {
    vec2 u = warp(uv, ks[c]);
    u.x += sh[c] * pscale / res.x;
    float val = scene(u, c);
    if (amt > 0.0) {
      float acc = 0.0;
      for (int j = 0; j < 12; j++) acc += scene(u + vec2(off + float(j) * 0.005, 0.0), c);
      val = val * (1.0 - amt * 0.55) + acc / 12.0 * amt;
    }
    col[c] = val;
  }

  // hot cores burn toward white
  float m = max(col.r, max(col.g, col.b));
  col += max(m - 1.0, 0.0) * hot;

  vec2 fc = gl_FragCoord.xy;
  // aperture grille (3 output px per triad); fades to its mean when too fine to draw
  float pitch = 3.0 * pscale;
  float aa = clamp((pitch - 1.6) / 1.4, 0.0, 1.0);
  float ph = fract(fc.x / pitch) * 3.0;
  vec3 tri = vec3(step(ph, 1.0), step(1.0, ph) * step(ph, 2.0), step(2.0, ph));
  tri = mix(vec3(0.45), vec3(1.0), tri);
  col *= mix(vec3(1.0), mix(vec3(0.633), tri, aa), grille);
  // scanlines (4 output px per line)
  float sp = 4.0 * pscale;
  float aa2 = clamp((sp - 1.6) / 1.4, 0.0, 1.0);
  float sl = fract((res.y - fc.y) / sp) > 0.75 ? 0.5 : 1.0;
  col *= mix(1.0, mix(0.875, sl, aa2), scan);
  col *= gain;

  // drips: faint vertical runs, only where there is glow nearby
  vec2 wu = warp(uv, 1.0);
  float glow = dot(texture(B3, wu).rgb, vec3(0.33)) + dot(texture(B2, wu).rgb, vec3(0.33));
  float colId = floor(fc.x / max(1.0, 2.0 * pscale));
  float hc = hash(vec2(colId, seed));
  if (hc > 0.988) {
    float y0 = hash(vec2(colId, seed + 3.1));
    float len = 0.03 + 0.12 * hash(vec2(colId, seed + 7.7));
    float t = (yy - y0) / len;
    if (t > 0.0 && t < 1.0) col += texture(B2, wu).rgb * 3.0 * drips * (1.0 - t) * smoothstep(0.0, 0.1, glow);
  }

  // specks
  vec2 cell = floor(fc / max(1.0, 3.0 * pscale));
  float hs = hash(cell + seed * 1.37);
  if (hs > 0.99955) col += vec3(0.5) * specks * hash(cell + 9.0);

  // vignette, lifted black, grain
  vec2 p = uv * 2.0 - 1.0;
  float vg = clamp(1.15 - vig * dot(p, p), 0.0, 1.0);
  col = col * vg + base * vg;
  col += (hash(fc + fract(seed * 0.123) * 97.0) - 0.5) * noise * 2.0;

  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 1.08));
  o = vec4(col, 1.0);
}`;

function compile(gl, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const loc = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
    loc[name] = gl.getUniformLocation(p, name);
  }
  return { p, loc };
}

export class CRT {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false });
    if (!gl) throw new Error('WebGL2 is not available in this browser.');
    this.gl = gl;
    this.copy = compile(gl, COPY);
    this.blur = compile(gl, BLUR);
    this.final = compile(gl, FINAL);
    this.vao = gl.createVertexArray();
    this.src = this.texture(1, 1);
    this.levels = [];
    this.sw = this.sh = 0;
  }

  texture(w, h) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  target(w, h) {
    const gl = this.gl;
    const tex = this.texture(w, h);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { tex, fb, w, h };
  }

  setSource(canvas2d) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas2d);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    if (canvas2d.width !== this.sw || canvas2d.height !== this.sh) {
      this.sw = canvas2d.width; this.sh = canvas2d.height;
      for (const L of this.levels) for (const t of [L.a, L.b]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
      this.levels = [2, 8, 32].map((f) => {
        const w = Math.max(1, Math.round(this.sw / f)), h = Math.max(1, Math.round(this.sh / f));
        return { a: this.target(w, h), b: this.target(w, h), w, h };
      });
    }
  }

  pass(prog, src, dst, uniforms = {}) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
    gl.viewport(0, 0, dst.w, dst.h);
    gl.useProgram(prog.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src);
    gl.uniform1i(prog.loc.t, 0);
    if (uniforms.dir) gl.uniform2fv(prog.loc.dir, uniforms.dir);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  render(p, outW, outH) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    let prev = this.src;
    for (const L of this.levels) {
      this.pass(this.copy, prev, L.a);
      for (const k of [1, 2.2]) {
        const r = p.radius * k;
        this.pass(this.blur, L.a.tex, L.b, { dir: [r / L.w, 0] });
        this.pass(this.blur, L.b.tex, L.a, { dir: [0, r / L.h] });
      }
      prev = L.a.tex;
    }

    const F = this.final;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, outW, outH);
    gl.useProgram(F.p);
    const texs = [this.src, ...this.levels.map((L) => L.a.tex)];
    ['S', 'B1', 'B2', 'B3'].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, texs[i]);
      gl.uniform1i(F.loc[name], i);
    });
    const u = F.loc;
    gl.uniform2f(u.res, outW, outH);
    gl.uniform1f(u.pscale, outH / p.outH);
    for (const k of ['bloom', 'bloomWide', 'chroma', 'shift', 'barrel', 'grille', 'scan', 'noise', 'vig', 'hot', 'drips', 'specks', 'seed', 'gain']) {
      gl.uniform1f(u[k], p[k]);
    }
    const b = new Float32Array(16);
    p.bands.slice(0, 4).forEach((x, i) => b.set(x, i * 4));
    gl.uniform4fv(u.bands, b);
    gl.uniform1i(u.nBands, Math.min(4, p.bands.length));
    gl.uniform3fv(u.base, p.base);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
