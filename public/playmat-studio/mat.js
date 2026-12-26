// Real-time playmat: a bendable sheet with a printed face, ribbed rubber underside
// and either a raw-cut or stitched edge. No dependencies.
const W = 1.714, H = 1, T = 0.013, NX = 150, NY = 88;

const common = `#version 300 es
precision highp float;
uniform vec4 uPeel;            // peel amount per corner: BL, BR, TL, TR
uniform vec3 uLight;
const vec2 HALF = vec2(${W / 2}, ${H / 2});
vec4 bend(vec2 p, out vec3 n) {
  vec3 q = vec3(p, 0.); n = vec3(0., 0., 1.);
  for (int i = 0; i < 4; i++) {
    float a = uPeel[i];
    if (a < .002) continue;
    vec2 sgn = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
    vec2 d = normalize(sgn * vec2(.82, 1.));
    float s = dot(p - sgn * HALF, d) + a;
    if (s <= 0.) continue;
    float R = .085 + a * .16, top = min(2.75, a * 9.), ang = min(s / R, top), rest = max(0., s - R * top);
    float along = R * sin(ang) + rest * cos(top), up = R * (1. - cos(ang)) + rest * sin(top);
    q.xy += d * (along - s); q.z += up;
    n = vec3(-sin(ang) * d, cos(ang));
  }
  return vec4(q, 1.);
}
float footprint(vec2 p, float d) {
  for (int i = 0; i < 4; i++) if (uPeel[i] > .002) {
    vec2 sgn = vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
    d = max(d, dot(p - sgn * HALF, normalize(sgn * vec2(.82, 1.))) + uPeel[i] - .05);
  }
  return d;
}
float sheet(vec2 p) { const float r = .045; vec2 q = abs(p) - HALF + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;

const matVS = common + `
in vec2 aPos; uniform mat4 uVP; uniform float uOff; uniform bool uShadowPass;
out vec2 vP; out vec3 vN, vW;
void main() {
  vec3 n; vec3 q = bend(aPos, n).xyz + vec3(0., 0., ${T / 2}); q += n * uOff;
  vP = aPos; vN = n; vW = q;
  if (uShadowPass) { vec2 g = q.xy - uLight.xy / uLight.z * q.z; gl_Position = vec4(g / vec2(1.25, .95), 1. - q.z * 2.2, 1.); }
  else gl_Position = uVP * vec4(q, 1.);
}`;

const shadowLookup = `
uniform sampler2D uHeights;
float shade(vec3 w, float bias, float spread) {
  vec2 g = (w.xy - uLight.xy / uLight.z * w.z) / vec2(1.25, .95) * .5 + .5; float s = 0., turn = 6.2832 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
  for (int i = 0; i < 20; i++) {
    float r = sqrt((float(i) + .5) / 20.) * spread, t = float(i) * 2.39996 + turn;
    float z = texture(uHeights, g + r * vec2(cos(t) * .76, sin(t))).r * .8;
    s += smoothstep(bias, bias + .02, z - w.z);
  }
  return s / 20.;
}`;

const matFS = common + shadowLookup + `
in vec2 vP; in vec3 vN, vW; out vec4 o;
uniform sampler2D uA, uB; uniform float uMix, uStitch, uDouble; uniform int uLayer; uniform vec3 uEye; uniform bool uShadowPass;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float around(vec2 p) {
  const float r = .045; vec2 q = abs(p) - HALF + r;
  if (q.x > 0. && q.y > 0.) return atan(q.y, q.x) * r;
  return q.x > q.y ? p.y : p.x;
}
void main() {
  float t = around(vP), wave = cos(t * 6.2832 / .0115), sd = sheet(vP) - uStitch * .0016 * wave;
  float aa = fwidth(sd), cover = clamp(.5 - sd / aa, 0., 1.);
  if (cover < .02) discard;
  if (uShadowPass) { o = vec4(vW.z / .8, 0., 0., 1.); return; }
  if (uLayer == 1 && sd < -.012) discard;
  vec3 N = normalize(vN), L = normalize(uLight), V = normalize(uEye - vW);
  float fine = 1. - smoothstep(.0018, .006, fwidth(vP.x) + fwidth(vP.y));
  float band = uStitch * smoothstep(-.0185 - aa, -.0185 + aa, sd), thread = .5 + .5 * wave;
  float threads = 1. - smoothstep(.002, .007, fwidth(t));
  thread = mix(.6, thread, threads);
  vec3 c; float spec = 0.;
  if (uLayer == 2) {
    vec2 uv = vP / vec2(${W}, ${H}) + .5; uv.y = 1. - uv.y;
    vec2 cell = floor(uv * vec2(48., 28.));
    float swap = step(hash(cell) * .55 + (1. - uv.x) * .0 + uv.x * .45, uMix * 1.02 - .01);
    c = mix(texture(uA, uv).rgb, texture(uB, uv).rgb, swap); c = pow(c, vec3(2.2));
    c *= 1. + fine * .1 * (sin(vP.x * 1500.) * sin(vP.y * 1500.));
    c = mix(c, mix(c, vec3(.8), .045) * (.4 + 1.15 * thread), band);
    float row = uDouble * smoothstep(.0028, .0012, abs(sd + .029)) * smoothstep(.15, .45, thread);
    c = mix(c, mix(c, vec3(.8), .3) * 1.25, row);
    c = mix(c, vec3(.42, .3, .19), (1. - uStitch) * smoothstep(-.0035, -.001, sd) * .7);
    spec = pow(max(dot(N, normalize(L + V)), 0.), 18.) * .012;
  } else if (uLayer == 0) {
    N = -N;
    vec2 r = vec2(vP.x * .97 + vP.y * .24, vP.y * .97 - vP.x * .24);
    float rib = abs(fract(r.x / .0165) - .5) * 2., tick = abs(fract(r.y / .0075 + rib * .8) - .5) * 2.;
    float keep = 1. - smoothstep(.003, .010, fwidth(r.x));
    float hgt = mix(.5, smoothstep(.15, .75, rib) * (.55 + .45 * smoothstep(.1, .6, tick)), keep);
    c = mix(vec3(.006, .007, .009), vec3(.045, .048, .054), hgt);
    N = normalize(N + vec3(.35 * (hgt - .5), .25 * (hgt - .5), 0.));
    spec = pow(max(dot(N, normalize(L + V)), 0.), 9.) * .13 * (.25 + hgt);
    c = mix(c, vec3(.72, .7, .66), uDouble * smoothstep(.0028, .0012, abs(sd + .029)) * smoothstep(.15, .45, thread));
    float line = smoothstep(.0035, .0015, abs(sd + .0085));
    c = mix(c, mix(vec3(.02), vec3(.72, .7, .66), max(smoothstep(.25, .7, thread), line)), band);
    c = mix(c, vec3(.42, .3, .19), (1. - uStitch) * smoothstep(-.003, -.001, sd) * .6);
  } else c = mix(vec3(.014, .014, .017), vec3(.6, .57, .53) * (.1 + .9 * thread), uStitch);
  float lit = max(dot(N, L), 0.), sh = uLayer == 0 ? 0. : shade(vW, .02, .035);
  c *= (.34 + .78 * lit * (1. - .8 * sh)) * (1. - .28 * sh); c += spec * (1. - sh);
  o = vec4(pow(c, vec3(1. / 2.2)), 1.) * cover;
}`;

const tableVS = `#version 300 es
in vec2 aPos; uniform mat4 uVP; out vec3 vW; void main() { vW = vec3(aPos * 3.2, 0.); gl_Position = uVP * vec4(vW, 1.); }`;
const tableFS = common + shadowLookup + `
in vec3 vW; out vec4 o;
void main() {
  vec2 g = vW.xy + uLight.xy / uLight.z * .02; float d = footprint(g, sheet(g)), near = .34 * exp(-max(d, 0.) / .03) + .10 * exp(-max(d, 0.) / .06);
  float a = clamp(near + .42 * shade(vW, .012, .05), 0., .72) * smoothstep(.34, .16, d);
  o = vec4(vec3(.09, .06, .2) * a, a);
}`;

const sub = (a, b) => a.map((v, i) => v - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); };

export function createMat(canvas, { reduced = false } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  function program(vs, fs) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  }

  const pos = new Float32Array((NX + 1) * (NY + 1) * 2), idx = new Uint16Array(NX * NY * 6);
  for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    pos[k++] = (i / NX - .5) * (W + .008); pos[k++] = (j / NY - .5) * (H + .008);
  }
  for (let j = 0, k = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const a = j * (NX + 1) + i, b = a + NX + 1;
    idx.set([a, a + 1, b, a + 1, b + 1, b], k); k += 6;
  }

  function mesh(points, indices) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return vao;
  }

  let mat, table, sheetMesh, tableMesh, fbo, heights, textures, sources = [null, null];
  const FW = 640, FH = 486;
  function build() {
    mat = program(matVS, matFS); table = program(tableVS, tableFS);
    sheetMesh = mesh(pos, idx); tableMesh = mesh(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), new Uint16Array([0, 1, 2, 1, 3, 2]));
    heights = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, heights);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, FW, FH);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, heights, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    textures = [gl.createTexture(), gl.createTexture()];
    sources.forEach((s, i) => s && upload(textures[i], s));
  }
  function upload(texture, source) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic');
    if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  build();

  // Bottom-right corner rests slightly open so the underside is always visible.
  const REST = [0, .43, 0, 0], corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const peel = reduced ? [...REST] : [0, 0, 0, 0], target = [...REST], speed = [0, 0, 0, 0];
  let cam = [0, 0], camTo = [0, 0], mix = 1, stitch = 0, stitchTo = 0, double = 0, eye, basis, frame = 0, last = 0, visible = true, scale = 1;

  function camera() {
    const aspect = canvas.width / canvas.height, f = 1 / Math.tan(.27);
    const dist = Math.max(1.06 * f / aspect * W / 2 + .42, .72 * f);
    const dir = unit([cam[0] * .16, -.62 + cam[1] * .1, 1]); eye = dir.map(v => v * dist);
    const at = [0, -.035, .03], z = unit(sub(eye, at)), x = unit(cross([0, 1, 0], z)), y = cross(z, x), n = .1, fr = 12;
    basis = { x, y, z, f, aspect };
    const P = [f / aspect, f, (fr + n) / (n - fr), 2 * fr * n / (n - fr)], t = [-dot(x, eye), -dot(y, eye), -dot(z, eye)];
    return new Float32Array([
      P[0] * x[0], P[1] * y[0], P[2] * z[0], -z[0], P[0] * x[1], P[1] * y[1], P[2] * z[1], -z[1],
      P[0] * x[2], P[1] * y[2], P[2] * z[2], -z[2], P[0] * t[0], P[1] * t[1], P[2] * t[2] + P[3], -t[2]]);
  }

  function draw() {
    const vp = camera(), light = [-.42 + cam[0] * .35, .5 + cam[1] * .2, 1];
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null);
    const useMat = shadow => {
      const { p, u } = mat; gl.useProgram(p);
      gl.uniform4fv(u.uPeel, peel); gl.uniform3fv(u.uLight, light); gl.uniformMatrix4fv(u.uVP, false, vp);
      gl.uniform1i(u.uShadowPass, shadow); gl.uniform1f(u.uMix, mix); gl.uniform1f(u.uStitch, stitch); gl.uniform1f(u.uDouble, double); gl.uniform3fv(u.uEye, eye);
      gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1i(u.uHeights, 2);
      gl.bindVertexArray(sheetMesh); return u;
    };
    const elements = () => gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, textures[0]);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, textures[1]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, FW, FH);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE);
    let u = useMat(true); gl.uniform1f(u.uOff, 0); elements();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, heights);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(table.p); gl.uniform4fv(table.u.uPeel, peel); gl.uniform3fv(table.u.uLight, light);
    gl.uniformMatrix4fv(table.u.uVP, false, vp); gl.uniform1i(table.u.uHeights, 2);
    gl.depthMask(false); gl.bindVertexArray(tableMesh); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);

    u = useMat(false); gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT); gl.uniform1i(u.uLayer, 0); gl.uniform1f(u.uOff, -T / 2); elements();
    gl.disable(gl.CULL_FACE); gl.uniform1i(u.uLayer, 1);
    for (let i = 1; i < 6; i++) { gl.uniform1f(u.uOff, T * (i / 6 - .5)); elements(); }
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.uniform1i(u.uLayer, 2); gl.uniform1f(u.uOff, T / 2); elements();
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(.033, (now - (last || now - 16)) / 1000); last = now;
    let busy = false;
    for (let i = 0; i < 4; i++) {
      speed[i] += ((target[i] - peel[i]) * 70 - speed[i] * 13) * dt; peel[i] = Math.max(0, peel[i] + speed[i] * dt);
      if (Math.abs(speed[i]) > .0008 || Math.abs(target[i] - peel[i]) > .0008) busy = true;
    }
    for (let i = 0; i < 2; i++) { cam[i] += (camTo[i] - cam[i]) * (1 - Math.exp(-dt * 6)); if (Math.abs(camTo[i] - cam[i]) > .001) busy = true; }
    if (mix < 1) { mix = Math.min(1, mix + dt / .55); busy = true; }
    if (stitch !== stitchTo) { stitch += Math.sign(stitchTo - stitch) * Math.min(Math.abs(stitchTo - stitch), dt / .25); busy = true; }
    draw();
    if (busy && visible) wake(); else last = 0;
  }
  function wake() {
    if (frame || !visible || gl.isContextLost()) return;
    if (reduced) { target.forEach((v, i) => { peel[i] = v; speed[i] = 0; }); cam = [0, 0]; camTo = [0, 0]; mix = 1; stitch = stitchTo; }
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(r.width * scale); canvas.height = Math.round(r.height * scale); wake();
  }

  function point(clientX, clientY) {
    if (reduced || !basis) return;
    const r = canvas.getBoundingClientRect();
    const x = (clientX - r.left) / r.width * 2 - 1, y = 1 - (clientY - r.top) / r.height * 2;
    camTo = [Math.max(-1.4, Math.min(1.4, x)), Math.max(-1.4, Math.min(1.4, y))];
    const ray = [0, 1, 2].map(i => basis.x[i] * x * basis.aspect / basis.f + basis.y[i] * y / basis.f - basis.z[i]);
    const k = -eye[2] / ray[2], px = eye[0] + ray[0] * k, py = eye[1] + ray[1] * k;
    let best = -1, near = .62;
    corners.forEach(([a, b], i) => { const d = Math.hypot(px - a * W / 2, py - b * H / 2); if (d < near) { near = d; best = i; } });
    for (let i = 0; i < 4; i++) {
      const pull = i === best ? 1 - near / .62 : 0;
      target[i] = Math.max(best >= 0 && i !== best ? REST[i] * .35 : REST[i], .64 * Math.min(1, pull * 1.5));
    }
    wake();
  }
  function release() { REST.forEach((v, i) => { target[i] = v; }); camTo = [0, 0]; wake(); }

  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { build(); wake(); });
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(canvas);
  resize();

  return {
    point, release,
    setEdge(kind) { stitchTo = kind === 'regular' ? 0 : 1; double = kind === 'double' ? 1 : 0; wake(); },
    setArt(source) {
      const first = !sources[1];
      textures.reverse(); sources = [sources[1] || source, source];
      if (first) upload(textures[0], source);
      upload(textures[1], source); mix = first || reduced ? 1 : 0; wake();
    },
  };
}
