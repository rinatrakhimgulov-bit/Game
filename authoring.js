var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};

// studio/recipe.js
var recipe_exports = {};
__export(recipe_exports, {
  LABELS: () => LABELS,
  PARAMS: () => PARAMS,
  createRecipe: () => createRecipe,
  normalizeRecipe: () => normalizeRecipe
});
var PARAMS = Object.freeze({
  height: [1.35, 2.4, 1.8],
  legRatio: [0.43, 0.57, 0.49],
  shoulder: [0.19, 0.3, 0.245],
  pelvis: [0.13, 0.23, 0.175],
  chestDepth: [0.085, 0.17, 0.12],
  waist: [0.09, 0.2, 0.135],
  mass: [0.6, 1.45, 1],
  armRatio: [0.32, 0.41, 0.36],
  armBulk: [0.55, 1.55, 1],
  legBulk: [0.55, 1.55, 1],
  headRatio: [0.105, 0.155, 0.13],
  neck: [0.65, 1.35, 1],
  hand: [0.8, 1.25, 1],
  foot: [0.8, 1.25, 1],
  stance: [0.1, 0.25, 0.16],
  armSpread: [0, 0.27, 0.12]
});
var LABELS = Object.freeze({ height: "\u0420\u043E\u0441\u0442, \u043C", legRatio: "\u0414\u043B\u0438\u043D\u0430 \u043D\u043E\u0433 / \u0440\u043E\u0441\u0442", shoulder: "\u0428\u0438\u0440\u0438\u043D\u0430 \u043F\u043B\u0435\u0447 / \u0440\u043E\u0441\u0442", pelvis: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0442\u0430\u0437\u0430 / \u0440\u043E\u0441\u0442", chestDepth: "\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0433\u0440\u0443\u0434\u0438 / \u0440\u043E\u0441\u0442", waist: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0442\u0430\u043B\u0438\u0438 / \u0440\u043E\u0441\u0442", mass: "\u041C\u0430\u0441\u0441\u0430 \u043A\u043E\u0440\u043F\u0443\u0441\u0430", armRatio: "\u0414\u043B\u0438\u043D\u0430 \u0440\u0443\u043A / \u0440\u043E\u0441\u0442", armBulk: "\u041E\u0431\u044A\u0451\u043C \u0440\u0443\u043A", legBulk: "\u041E\u0431\u044A\u0451\u043C \u043D\u043E\u0433", headRatio: "\u0412\u044B\u0441\u043E\u0442\u0430 \u0433\u043E\u043B\u043E\u0432\u044B / \u0440\u043E\u0441\u0442", neck: "\u0422\u043E\u043B\u0449\u0438\u043D\u0430 \u0448\u0435\u0438", hand: "\u0420\u0430\u0437\u043C\u0435\u0440 \u043A\u0438\u0441\u0442\u0435\u0439", foot: "\u0420\u0430\u0437\u043C\u0435\u0440 \u0441\u0442\u043E\u043F", stance: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0441\u0442\u043E\u0439\u043A\u0438 / \u0440\u043E\u0441\u0442", armSpread: "\u041E\u0442\u0432\u0435\u0434\u0435\u043D\u0438\u0435 \u0440\u0443\u043A" });
var n = (x, lo, hi, key) => {
  if (!Number.isFinite(x) || x < lo || x > hi) throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440 " + key);
  return x;
};
var hex = (x) => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x);
function createRecipe() {
  return { schema: "astra.studio.character", version: 1, anatomy: Object.fromEntries(Object.entries(PARAMS).map(([k, v]) => [k, v[2]])), material: { color: "#9b8071", roughness: 0.72, metalness: 0 } };
}
function normalizeRecipe(r) {
  if (r?.schema !== "astra.studio.character" || r.version !== 1 || !r.anatomy || !r.material) throw Error("\u041D\u0435\u0441\u043E\u0432\u043C\u0435\u0441\u0442\u0438\u043C\u044B\u0439 recipe");
  const anatomy = Object.fromEntries(Object.entries(PARAMS).map(([k, [lo, hi]]) => [k, n(r.anatomy[k], lo, hi, k)]));
  if (!hex(r.material.color)) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0446\u0432\u0435\u0442");
  return { schema: r.schema, version: 1, anatomy, material: { color: r.material.color.toLowerCase(), roughness: n(r.material.roughness, 0, 1, "roughness"), metalness: n(r.material.metalness, 0, 1, "metalness") } };
}

// studio/anatomy.js
var anatomy_exports = {};
__export(anatomy_exports, {
  generateAnatomy: () => generateAnatomy,
  sweep: () => sweep,
  toOBJ: () => toOBJ
});
var add = (a, b) => a.map((v, i) => v + b[i]);
var sub = (a, b) => a.map((v, i) => v - b[i]);
var mul = (a, s) => a.map((v) => v * s);
var dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var unit = (a) => mul(a, 1 / Math.hypot(...a));
var lerp = (a, b, t) => add(a, mul(sub(b, a), t));
function sweep(name2, start, end, profile, sides2 = 32) {
  if (!Number.isInteger(sides2) || sides2 < 8 || sides2 > 64 || !Array.isArray(profile) || profile.length < 2 || Math.hypot(...sub(end, start)) < 1e-5) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C");
  const axis = unit(sub(end, start)), ref = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], ex = unit(sub(ref, mul(axis, dot(ref, axis)))), ez = cross(ex, axis);
  const positions = [], indices = [], uv = [];
  let last = -1;
  for (const [t, rx, rz, offset = 0] of profile) {
    if (![t, rx, rz, offset].every(Number.isFinite) || t < 0 || t > 1 || t <= last || rx <= 0 || rz <= 0) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0441\u0435\u0447\u0435\u043D\u0438\u0435");
    last = t;
    const c = add(lerp(start, end, t), mul(ez, offset));
    for (let i = 0; i < sides2; i++) {
      const a = i / sides2 * Math.PI * 2;
      positions.push(...add(c, add(mul(ex, rx * Math.cos(a)), mul(ez, rz * Math.sin(a)))));
      uv.push(i / sides2, t);
    }
  }
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < sides2; i++) {
    const a = j * sides2 + i, b = j * sides2 + (i + 1) % sides2, c = a + sides2, d = b + sides2;
    indices.push(a, c, b, b, c, d);
  }
  const lastRing = (profile.length - 1) * sides2;
  for (const [row, forward] of [[0, true], [profile.length - 1, false]]) {
    const [t, , , offset = 0] = profile[row], center = positions.length / 3;
    positions.push(...add(lerp(start, end, t), mul(ez, offset)));
    uv.push(0.5, t);
    const k = forward ? 0 : lastRing;
    for (let i = 0; i < sides2; i++) {
      const a = k + i, b = k + (i + 1) % sides2;
      indices.push(center, ...forward ? [a, b] : [b, a]);
    }
  }
  return { name: name2, positions, indices, uv };
}
function generateAnatomy(recipe2, sides2 = 32) {
  const p = normalizeRecipe(recipe2).anatomy, H = p.height, M = p.mass;
  const hip = H * p.legRatio, headH = H * p.headRatio, headBase = H - headH, shoulder = headBase - H * 0.064;
  const shoulderX = H * p.shoulder * 0.5, hipX = H * p.pelvis * 0.27, ankleY = H * 0.045 * p.foot;
  const waistY = hip + (shoulder - hip) * 0.28, chestY = hip + (shoulder - hip) * 0.75;
  const segments = [], anchors = {};
  const mesh = (name2, a, b, rows2) => segments.push(sweep(name2, a, b, rows2, sides2));
  mesh("torso", [0, hip - H * 0.035, 0], [0, shoulder + H * 0.025, 0], [
    [0, H * p.pelvis * 0.4 * M, H * 0.061 * M, -H * 8e-3],
    [0.16, H * p.pelvis * 0.52 * M, H * 0.071 * M, -H * 8e-3],
    [0.35, H * p.waist * 0.5 * M, H * 0.057 * M],
    [0.55, H * p.waist * 0.57 * M, H * p.chestDepth * 0.39 * M],
    [0.76, H * p.shoulder * 0.43 * M, H * p.chestDepth * 0.5 * M, H * 6e-3],
    [0.9, H * p.shoulder * 0.47 * M, H * p.chestDepth * 0.46 * M],
    [1, H * p.shoulder * 0.3 * M, H * 0.052 * M]
  ]);
  const neckR = H * 0.032 * p.neck;
  mesh("neck", [0, shoulder, 0], [0, headBase + headH * 0.17, 0], [[0, neckR * 1.35, neckR * 1.13], [0.45, neckR, neckR * 0.9], [1, neckR * 0.9, neckR * 0.85]]);
  mesh("head", [0, headBase, 0], [0, H, 0], [[0, headH * 0.16, headH * 0.14, headH * 0.08], [0.14, headH * 0.26, headH * 0.24, headH * 0.06], [0.35, headH * 0.31, headH * 0.31, headH * 0.015], [0.6, headH * 0.36, headH * 0.37, -headH * 0.035], [0.82, headH * 0.3, headH * 0.3, -headH * 0.035], [0.96, headH * 0.14, headH * 0.14, -headH * 0.025], [1, headH * 0.025, headH * 0.025, -headH * 0.025]]);
  anchors.pelvis = [0, hip, 0];
  anchors.waist = [0, waistY, 0];
  anchors.chest = [0, chestY, 0];
  anchors.neck = [0, headBase, 0];
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", A = H * p.armRatio, spread = p.armSpread, upper = A * 0.53, lower = A * 0.47;
    const sh = [sign * shoulderX, shoulder, 0], el = [sign * (shoulderX + upper * spread), shoulder - upper * Math.sqrt(1 - spread ** 2), 0], wr = [sign * (Math.abs(el[0]) + lower * spread), el[1] - lower * Math.sqrt(1 - spread ** 2), H * 6e-3];
    const ar = H * 0.036 * p.armBulk, fr = H * 0.027 * p.armBulk;
    mesh(side + "_upper_arm", add(el, [0, -H * 0.012, 0]), sh, [[0, ar * 0.66, ar * 0.7], [0.25, ar * 0.89, ar * 0.91], [0.62, ar, ar * 0.91], [0.86, ar * 1.08, ar], [1, ar * 0.63, ar * 0.63]]);
    mesh(side + "_forearm", wr, add(el, [0, H * 0.012, 0]), [[0, fr * 0.61, fr * 0.64], [0.27, fr * 0.78, fr * 0.72], [0.66, fr * 1.05, fr * 0.94], [1, fr * 0.87, fr * 0.87]]);
    const handL = H * 0.103 * p.hand, handW = H * 0.027 * p.hand;
    const fingertips = add(wr, [sign * handL * spread, -handL * Math.sqrt(1 - spread ** 2), 0]);
    mesh(side + "_hand", fingertips, add(wr, [0, H * 9e-3, 0]), [[0, handW * 0.4, handW * 0.29], [0.22, handW * 0.63, handW * 0.36], [0.48, handW, handW * 0.43], [0.72, handW * 0.95, handW * 0.5], [1, handW * 0.52, handW * 0.43]]);
    const hp = [sign * hipX, hip, 0], kn = [sign * (H * p.stance * 0.5 + hipX) * 0.5, ankleY + (hip - ankleY) * 0.5, H * 0.018], an = [sign * H * p.stance * 0.5, ankleY, 0];
    const tr = H * 0.055 * p.legBulk, sr = H * 0.033 * p.legBulk;
    mesh(side + "_thigh", add(kn, [0, -H * 0.016, 0]), add(hp, [0, H * 0.035, 0]), [[0, tr * 0.58, tr * 0.65], [0.25, tr * 0.78, tr * 0.78], [0.55, tr, tr * 0.97], [0.82, tr * 1.05, tr * 1.04], [1, tr * 0.82, tr * 0.83]]);
    mesh(side + "_shin", an, add(kn, [0, H * 0.016, 0]), [[0, sr * 0.57, sr * 0.58], [0.25, sr * 0.73, sr * 0.72], [0.58, sr * 1.06, sr * 1.12, -H * 7e-3], [0.83, sr * 0.91, sr * 0.88], [1, sr * 0.9, sr * 0.85]]);
    const fw = H * 0.032 * p.foot, fl = H * 0.135 * p.foot;
    mesh(side + "_foot", [an[0], H * 0.027, -fl * 0.25], [an[0], H * 0.027, fl * 0.75], [[0, fw * 0.58, H * 0.023], [0.18, fw * 0.86, H * 0.027], [0.48, fw, H * 0.023], [0.79, fw * 1.07, H * 0.017], [1, fw * 0.62, H * 0.01]]);
    Object.assign(anchors, { [side + "_shoulder"]: sh, [side + "_elbow"]: el, [side + "_wrist"]: wr, [side + "_hip"]: hp, [side + "_knee"]: kn, [side + "_ankle"]: an });
  }
  return { segments, anchors, units: "metres", topology: "closed-segments", rigged: false };
}
function toOBJ(model) {
  let o = "# Astra Studio procedural anatomy; closed independent segments\n", offset = 1;
  for (const s of model.segments) {
    o += "o " + s.name + "\n";
    for (let i = 0; i < s.positions.length; i += 3) o += "v " + s.positions.slice(i, i + 3).map((v) => v.toFixed(7)).join(" ") + "\n";
    for (let i = 0; i < s.indices.length; i += 3) o += "f " + s.indices.slice(i, i + 3).map((v) => v + offset).join(" ") + "\n";
    offset += s.positions.length / 3;
  }
  return o;
}

// studio/anatomy-surface.js
var anatomy_surface_exports = {};
__export(anatomy_surface_exports, {
  buildBodyVolumes: () => buildBodyVolumes,
  generateSurface: () => generateSurface,
  normalizeSurfaceSettings: () => normalizeSurfaceSettings
});

// studio/volume-fusion.js
var volume_fusion_exports = {};
__export(volume_fusion_exports, {
  auditSurface: () => auditSurface,
  compileSweep: () => compileSweep,
  fuseLocalVolumes: () => fuseLocalVolumes,
  fuseVolumes: () => fuseVolumes,
  smoothMin: () => smoothMin,
  sphereVolume: () => sphereVolume
});
var clamp = (x, a, b) => Math.max(a, Math.min(b, x));
var sub2 = (a, b) => a.map((x, i) => x - b[i]);
var dot2 = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
var norm = (a) => Math.hypot(...a);
var unit2 = (a) => a.map((x) => x / norm(a));
function compileSweep(s, sides2 = 32) {
  if (!s || !Array.isArray(s.positions) || !Number.isInteger(sides2) || sides2 < 8 || (s.positions.length / 3 - 2) % sides2 !== 0) throw Error("Invalid sweep");
  const n2 = (s.positions.length / 3 - 2) / sides2;
  if (n2 < 2) throw Error("Invalid ring count");
  const rings = [];
  for (let j = 0; j < n2; j++) {
    const p = (i) => s.positions.slice((j * sides2 + i) * 3, (j * sides2 + i) * 3 + 3);
    const a = p(0), b = p(sides2 / 2), c = a.map((x, i) => (x + b[i]) / 2), u = sub2(a, c), v = sub2(p(sides2 / 4), c);
    if (norm(u) < 1e-8 || norm(v) < 1e-8) throw Error("Degenerate ring");
    rings.push({ c, u: unit2(u), v: unit2(v), rx: norm(u), rz: norm(v) });
  }
  const axis = unit2(sub2(rings[n2 - 1].c, rings[0].c)), origin = rings[0].c;
  const ts = rings.map((r) => dot2(sub2(r.c, origin), axis));
  if (ts.some((t, i) => i && t <= ts[i - 1])) throw Error("Non-monotonic rings");
  const last = ts[n2 - 1], min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < s.positions.length; i++) {
    const k = i % 3;
    min[k] = Math.min(min[k], s.positions[i]);
    max[k] = Math.max(max[k], s.positions[i]);
  }
  return { name: s.name, min, max, distance(x, y, z) {
    const px = x - origin[0], py = y - origin[1], pz = z - origin[2], t = px * axis[0] + py * axis[1] + pz * axis[2], tc = clamp(t, 0, last);
    let j = 0;
    while (j < n2 - 2 && tc > ts[j + 1]) j++;
    const a = rings[j], b = rings[j + 1], f = (tc - ts[j]) / (ts[j + 1] - ts[j]);
    const dx = x - (a.c[0] + (b.c[0] - a.c[0]) * f), dy = y - (a.c[1] + (b.c[1] - a.c[1]) * f), dz = z - (a.c[2] + (b.c[2] - a.c[2]) * f);
    const rx = a.rx + (b.rx - a.rx) * f, rz = a.rz + (b.rz - a.rz) * f;
    const u = (dx * a.u[0] + dy * a.u[1] + dz * a.u[2]) / rx, v = (dx * a.v[0] + dy * a.v[1] + dz * a.v[2]) / rz;
    const radial = (Math.hypot(u, v) - 1) * Math.min(rx, rz), cap = Math.max(-t, t - last);
    return Math.hypot(Math.max(radial, 0), Math.max(cap, 0)) + Math.min(Math.max(radial, cap), 0);
  } };
}
function sphereVolume(center, radius, name2 = "joint") {
  if (!Array.isArray(center) || center.length !== 3 || !center.every(Number.isFinite) || !Number.isFinite(radius) || radius <= 0) throw Error("Invalid sphere");
  return { name: name2, min: center.map((x) => x - radius), max: center.map((x) => x + radius), distance: (x, y, z) => Math.hypot(x - center[0], y - center[1], z - center[2]) - radius };
}
function smoothMin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
function fuseVolumes(volumes, { resolution = 84, blend = 0.012 } = {}) {
  if (!Array.isArray(volumes) || !volumes.length || volumes.length > 100 || !Number.isInteger(resolution) || resolution < 32 || resolution > 144 || !Number.isFinite(blend) || blend < 0 || blend > 0.08) throw Error("Invalid fusion settings");
  const low = [0, 1, 2].map((k) => Math.min(...volumes.map((v) => v.min[k]))), high = [0, 1, 2].map((k) => Math.max(...volumes.map((v) => v.max[k])));
  const step = Math.max(...high.map((v, k) => v - low[k])) / resolution, pad = blend * 2 + step * 3;
  const origin = low.map((v) => v - pad), size = high.map((v, k) => Math.ceil((v + pad - origin[k]) / step) + 1);
  const [nx, ny, nz] = size, N = nx * ny * nz;
  if (!Number.isFinite(step) || step <= 0 || N > 32e5) throw Error("Fusion grid exceeds budget");
  const field = new Float32Array(N), id = (x, y, z) => x + nx * (y + ny * z), at = (i) => [origin[0] + i % nx * step, origin[1] + Math.floor(i / nx) % ny * step, origin[2] + Math.floor(i / (nx * ny)) * step];
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const px = origin[0] + x * step, py = origin[1] + y * step, pz = origin[2] + z * step;
    let d = Infinity;
    for (const v of volumes) {
      const lower = Math.hypot(Math.max(v.min[0] - px, px - v.max[0], 0), Math.max(v.min[1] - py, py - v.max[1], 0), Math.max(v.min[2] - pz, pz - v.max[2], 0));
      if (lower > Math.max(0, d) + blend + step * 3 && lower > step * 4) continue;
      d = smoothMin(d, v.distance(px, py, pz), blend);
    }
    field[id(x, y, z)] = Math.abs(d) < step * 1e-6 ? step * 1e-6 : d;
  }
  return extract(field, origin, size, step, resolution, low, high);
}
function fuseLocalVolumes(volumes, { resolution, blend }) {
  if (!volumes.length || volumes.length > 320 || !Number.isInteger(resolution) || resolution < 48 || resolution > 220 || !Number.isFinite(blend) || blend < 0 || blend > 0.08) throw Error("Invalid local fusion settings");
  const low = [0, 1, 2].map((k) => Math.min(...volumes.map((v) => v.min[k]))), high = [0, 1, 2].map((k) => Math.max(...volumes.map((v) => v.max[k])));
  const step = Math.max(...high.map((v, k) => v - low[k])) / resolution;
  const origin = low.map((v) => v - blend * 2 - step * 3);
  const size = high.map((v, k) => Math.ceil((v + blend * 2 - origin[k]) / step) + 4);
  const [nx, ny, nz] = size, N = nx * ny * nz;
  if (!Number.isFinite(N) || N > 62e5) throw Error("Anatomy grid exceeds budget");
  const field = new Float32Array(N).fill(1);
  for (const v of volumes) {
    const k = v.blend ?? blend, margin = k * 2 + step * 3;
    const lo = v.min.map((p, i) => Math.max(0, Math.floor((p - margin - origin[i]) / step)));
    const hi = v.max.map((p, i) => Math.min(size[i] - 1, Math.ceil((p + margin - origin[i]) / step)));
    for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) {
      let i = lo[0] + nx * (y + ny * z);
      for (let x = lo[0]; x <= hi[0]; x++, i++) {
        const d = v.distance(origin[0] + x * step, origin[1] + y * step, origin[2] + z * step);
        field[i] = smoothMin(field[i], d, k);
      }
    }
  }
  for (let i = 0; i < N; i++) if (Math.abs(field[i]) < step * 1e-6) field[i] = step * 1e-6;
  return extract(field, origin, size, step, resolution, low, high);
}
function extract(field, origin, size, step, resolution, low, high) {
  const [nx, ny, nz] = size, N = nx * ny * nz, id = (x, y, z) => x + nx * (y + ny * z), at = (i) => [origin[0] + i % nx * step, origin[1] + Math.floor(i / nx) % ny * step, origin[2] + Math.floor(i / (nx * ny)) * step];
  const positions = [], indices = [], uv = [], edges = /* @__PURE__ */ new Map();
  function edge(a, b) {
    const key = Math.min(a, b) * N + Math.max(a, b);
    let i = edges.get(key);
    if (i !== void 0) return i;
    const p = at(a), q = at(b), t = clamp(field[a] / (field[a] - field[b]), 5e-3, 0.995), r = p.map((v, k) => v + (q[k] - v) * t);
    i = positions.length / 3;
    positions.push(...r);
    edges.set(key, i);
    return i;
  }
  function tri(a, b, c, inside, outside) {
    const p = positions.slice(a * 3, a * 3 + 3), q = positions.slice(b * 3, b * 3 + 3), r = positions.slice(c * 3, c * 3 + 3), u = sub2(q, p), v = sub2(r, p), n2 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (dot2(n2, sub2(at(outside), at(inside))) < 0) indices.push(a, c, b);
    else indices.push(a, b, c);
  }
  const tets = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7], [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const c = [id(x, y, z), id(x + 1, y, z), id(x, y + 1, z), id(x + 1, y + 1, z), id(x, y, z + 1), id(x + 1, y, z + 1), id(x, y + 1, z + 1), id(x + 1, y + 1, z + 1)];
    if (c.every((i) => field[i] > 0) || c.every((i) => field[i] < 0)) continue;
    for (const t of tets) {
      const ins = [], outs = [];
      for (const k of t) (field[c[k]] < 0 ? ins : outs).push(c[k]);
      if (ins.length === 1) {
        const a = ins[0];
        tri(...outs.map((b) => edge(a, b)), a, outs[0]);
      } else if (ins.length === 3) {
        const b = outs[0];
        tri(...ins.map((a) => edge(a, b)), ins[0], b);
      } else if (ins.length === 2) {
        const [a, b] = ins, [c2, d] = outs, ac = edge(a, c2), ad = edge(a, d), bc = edge(b, c2), bd = edge(b, d);
        tri(ac, ad, bd, a, c2);
        tri(ac, bd, bc, a, c2);
      }
    }
  }
  for (let i = 0; i < positions.length; i += 3) uv.push(Math.atan2(positions[i], positions[i + 2]) / (2 * Math.PI) + 0.5, (positions[i + 1] - low[1]) / (high[1] - low[1]));
  return { name: "fused_surface", positions, indices, uv, grid: { resolution, size, step }, uvQuality: "provisional" };
}
function auditSurface(s) {
  const n2 = s.positions.length / 3, parent = Array.from({ length: n2 }, (_, i) => i), edges = /* @__PURE__ */ new Map();
  let degenerate = 0, volume = 0;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  for (let i = 0; i < s.indices.length; i += 3) {
    const [a, b, c] = s.indices.slice(i, i + 3);
    if ([a, b, c].some((x) => !Number.isInteger(x) || x < 0 || x >= n2)) throw Error("Invalid index");
    parent[find(b)] = find(a);
    parent[find(c)] = find(a);
    const p = s.positions.slice(a * 3, a * 3 + 3), q = s.positions.slice(b * 3, b * 3 + 3), r = s.positions.slice(c * 3, c * 3 + 3), u = sub2(q, p), v = sub2(r, p), cross6 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (norm(cross6) < 1e-14) degenerate++;
    volume += dot2(p, [q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]]) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      const k = Math.min(x, y) * n2 + Math.max(x, y), e = edges.get(k) || [0, 0];
      e[0]++;
      e[1] += x < y ? 1 : -1;
      edges.set(k, e);
    }
  }
  return { vertices: n2, triangles: s.indices.length / 3, components: new Set(parent.map((_, i) => find(i))).size, boundary: [...edges.values()].filter((e) => e[0] === 1).length, nonManifold: [...edges.values()].filter((e) => e[0] > 2).length, orientationErrors: [...edges.values()].filter((e) => e[0] === 2 && e[1] !== 0).length, degenerate, volume };
}

// studio/anatomy-surface.js
function normalizeSurfaceSettings(s = {}) {
  const resolution = s.resolution ?? 84, blend = s.blend ?? 8e-3;
  if (![56, 84, 112].includes(resolution) || !Number.isFinite(blend) || blend < 0 || blend > 0.018) throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0435 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440\u044B \u043F\u043E\u0432\u0435\u0440\u0445\u043D\u043E\u0441\u0442\u0438");
  return { resolution, blend };
}
function buildBodyVolumes(recipe2, { terminalDetails = false } = {}) {
  const r = normalizeRecipe(recipe2), base = generateAnatomy(r), p = r.anatomy, H = p.height, a = base.anchors;
  const volumes = base.segments.filter((m) => !terminalDetails || !/^(head|[LR]_(hand|foot))$/.test(m.name)).map((m) => compileSweep(m));
  for (const side of ["L", "R"]) {
    const sh = a[side + "_shoulder"], el = a[side + "_elbow"], wr = a[side + "_wrist"], hp = a[side + "_hip"], kn = a[side + "_knee"], an = a[side + "_ankle"];
    volumes.push(sphereVolume(sh, H * 0.038 * p.armBulk, side + "_shoulder"));
    const torsoEdge = H * p.shoulder * 0.47 * p.mass;
    const inside = [Math.sign(sh[0]) * Math.min(torsoEdge * 0.6, Math.abs(sh[0]) * 0.65), sh[1] - H * 0.025, 0];
    const distance = Math.hypot(...sh.map((v, k) => v - inside[k])), radius = H * 0.029 * Math.max(0.7, p.armBulk), count2 = Math.max(2, Math.ceil(distance / radius));
    for (let i = 0; i <= count2; i++) volumes.push(sphereVolume(inside.map((v, k) => v + (sh[k] - v) * i / count2), radius, side + "_shoulder_bridge"));
    volumes.push(sphereVolume(el, H * 0.027 * p.armBulk, side + "_elbow"), sphereVolume(wr, H * 0.018 * p.hand, side + "_wrist"));
    volumes.push(sphereVolume(hp, H * 0.045 * p.legBulk, side + "_hip"), sphereVolume(kn, H * 0.033 * p.legBulk, side + "_knee"), sphereVolume(an, H * 0.026 * Math.max(0.75, p.foot), side + "_ankle"));
  }
  volumes.push(sphereVolume(a.neck, H * 0.028 * p.neck, "neck_join"));
  return { base, volumes };
}
function generateSurface(recipe2, settings = {}) {
  const r = normalizeRecipe(recipe2), s = normalizeSurfaceSettings(settings), { base, volumes } = buildBodyVolumes(r), H = r.anatomy.height;
  const surface = fuseVolumes(volumes, { resolution: s.resolution, blend: H * s.blend });
  const audit = auditSurface(surface);
  return { ...base, segments: [surface], topology: "implicit-fused-surface", audit, surfaceSettings: s };
}

// studio/volume-csg.js
var volume_csg_exports = {};
__export(volume_csg_exports, {
  subtractVolumes: () => subtractVolumes,
  unionVolumes: () => unionVolumes
});
function validate(v) {
  if (!v || !Array.isArray(v.min) || !Array.isArray(v.max) || v.min.length !== 3 || v.max.length !== 3 || !v.min.every(Number.isFinite) || !v.max.every(Number.isFinite) || v.min.some((x, i) => x >= v.max[i]) || typeof v.distance !== "function") throw Error("Invalid volume");
}
function unionVolumes(volumes, blend = 0, name2 = "union") {
  if (!Array.isArray(volumes) || !volumes.length || !Number.isFinite(blend) || blend < 0 || blend > 0.03) throw Error("Invalid union");
  volumes.forEach(validate);
  return { name: name2, min: [0, 1, 2].map((i) => Math.min(...volumes.map((v) => v.min[i])) - blend), max: [0, 1, 2].map((i) => Math.max(...volumes.map((v) => v.max[i])) + blend), distance(x, y, z) {
    let d = Infinity;
    for (const v of volumes) d = smoothMin(d, v.distance(x, y, z), blend);
    return d;
  } };
}
function subtractVolumes(base, cutters, blend = 0, name2 = "difference") {
  validate(base);
  if (!Array.isArray(cutters) || !Number.isFinite(blend) || blend < 0 || blend > 0.03) throw Error("Invalid difference");
  cutters.forEach(validate);
  return { name: name2, min: base.min.slice(), max: base.max.slice(), distance(x, y, z) {
    let d = base.distance(x, y, z);
    for (const v of cutters) d = -smoothMin(-d, v.distance(x, y, z), blend);
    return d;
  } };
}

// studio/appendages.js
var appendages_exports = {};
__export(appendages_exports, {
  DIGIT_LABELS: () => DIGIT_LABELS,
  DIGIT_PARAMS: () => DIGIT_PARAMS,
  buildAppendageVolumes: () => buildAppendageVolumes,
  createDigitRecipe: () => createDigitRecipe,
  ellipsoidVolume: () => ellipsoidVolume,
  generateAppendage: () => generateAppendage,
  normalizeDigitRecipe: () => normalizeDigitRecipe,
  taperedCapsule: () => taperedCapsule
});
var DIGIT_PARAMS = Object.freeze({
  length: [0.75, 1.3, 1],
  width: [0.8, 1.25, 1],
  thickness: [0.8, 1.2, 1],
  digitLength: [0.75, 1.25, 1],
  digitThickness: [0.82, 1.12, 1],
  spread: [0, 1, 0.35],
  curl: [0, 1, 0.08],
  thumb: [0, 1, 0.5]
});
var DIGIT_LABELS = { length: "\u0414\u043B\u0438\u043D\u0430", width: "\u0428\u0438\u0440\u0438\u043D\u0430", thickness: "\u0422\u043E\u043B\u0449\u0438\u043D\u0430", digitLength: "\u0414\u043B\u0438\u043D\u0430 \u043F\u0430\u043B\u044C\u0446\u0435\u0432", digitThickness: "\u0422\u043E\u043B\u0449\u0438\u043D\u0430 \u043F\u0430\u043B\u044C\u0446\u0435\u0432", spread: "\u0420\u0430\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u0435 \u043F\u0430\u043B\u044C\u0446\u0435\u0432", curl: "\u0421\u0433\u0438\u0431\u0430\u043D\u0438\u0435 \u043F\u0430\u043B\u044C\u0446\u0435\u0432", thumb: "\u041E\u0442\u0432\u0435\u0434\u0435\u043D\u0438\u0435 \u0431\u043E\u043B\u044C\u0448\u043E\u0433\u043E \u043F\u0430\u043B\u044C\u0446\u0430" };
function createDigitRecipe(kind = "hand", side = "R") {
  return normalizeDigitRecipe({ schema: "astra.studio.appendage", version: 1, kind, side, scale: 1, resolution: 112, parameters: Object.fromEntries(Object.entries(DIGIT_PARAMS).map(([k, v]) => [k, v[2]])) });
}
function normalizeDigitRecipe(r) {
  if (r?.schema !== "astra.studio.appendage" || r.version !== 1 || !["hand", "foot"].includes(r.kind) || !["L", "R"].includes(r.side) || ![84, 112, 144].includes(r.resolution) || !Number.isFinite(r.scale) || r.scale < 0.6 || r.scale > 1.5) throw Error("Invalid appendage recipe");
  const parameters = Object.fromEntries(Object.entries(DIGIT_PARAMS).map(([k, [lo, hi]]) => {
    const v = r.parameters?.[k];
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Invalid parameter " + k);
    return [k, v];
  }));
  return { schema: r.schema, version: 1, kind: r.kind, side: r.side, scale: r.scale, resolution: r.resolution, parameters };
}
var sub3 = (a, b) => a.map((v, i) => v - b[i]);
var dot3 = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
var lerp2 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
var clamp2 = (v, a, b) => Math.max(a, Math.min(b, v));
function taperedCapsule(a, b, r0, r1, name2) {
  if (![...a, ...b, r0, r1].every(Number.isFinite) || r0 <= 0 || r1 <= 0) throw Error("Invalid capsule");
  const d = sub3(b, a), dd = dot3(d, d);
  if (dd < 1e-12) throw Error("Zero length capsule");
  const r = Math.max(r0, r1);
  return { name: name2, min: a.map((x, i) => Math.min(x, b[i]) - r), max: a.map((x, i) => Math.max(x, b[i]) + r), distance(x, y, z) {
    const p = [x, y, z], t = clamp2(dot3(sub3(p, a), d) / dd, 0, 1), c = lerp2(a, b, t);
    return Math.hypot(...sub3(p, c)) - (r0 + (r1 - r0) * t);
  } };
}
function ellipsoidVolume(c, r, name2) {
  if (![...c, ...r].every(Number.isFinite) || r.some((x) => x <= 0)) throw Error("Invalid ellipsoid");
  return { name: name2, min: c.map((v, i) => v - r[i]), max: c.map((v, i) => v + r[i]), distance(x, y, z) {
    return (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(...r);
  } };
}
function buildAppendageVolumes(input) {
  const r = normalizeDigitRecipe(input), p = r.parameters, S = r.scale, sign = r.side === "R" ? 1 : -1, volumes = [], anchors = {}, digits = [];
  const point = (v) => [v[0] * S * sign, v[1] * S, v[2] * S];
  const ell = (name2, c, r2) => volumes.push(ellipsoidVolume(point(c), r2.map((v) => v * S), name2));
  const capsule = (name2, a, b, r0, r1) => volumes.push(taperedCapsule(point(a), point(b), r0 * S, r1 * S, name2));
  const anchor = (name2, v) => anchors[name2] = point(v);
  const chain2 = (name2, start, lengths, directions, radii) => {
    let a = start;
    const points = [point(a)];
    anchor(name2 + "_base", a);
    for (let i = 0; i < lengths.length; i++) {
      const d = directions[i], norm3 = Math.hypot(...d), b = a.map((v, k) => v + lengths[i] * d[k] / norm3);
      capsule(name2 + "_" + i, a, b, radii[i], radii[i + 1]);
      anchor(name2 + "_joint_" + (i + 1), b);
      points.push(point(b));
      a = b;
    }
    digits.push({ name: name2, points });
  };
  if (r.kind === "hand") {
    const W = 0.042 * p.width, L = 0.092 * p.length, T = 0.014 * p.thickness;
    ell("palm", [0, L * 0.5, 0], [W, L * 0.57, T]);
    ell("wrist", [0, 0, 0], [W * 0.59, L * 0.2, T * 0.83]);
    anchor("attachment", [0, 0, 0]);
    const names = ["index", "middle", "ring", "little"], lengths = [0.073, 0.081, 0.075, 0.059], x = [0.7, 0.23, -0.24, -0.7], rad = [84e-4, 87e-4, 81e-4, 68e-4];
    for (let i = 0; i < 4; i++) {
      const l2 = lengths[i] * p.digitLength * p.length, rr2 = rad[i] * p.digitThickness;
      const start = [x[i] * W, L * (0.9 - 0.07 * Math.abs(x[i])), 0];
      const sx = x[i] * p.spread * 0.2, angles = [0.12, 0.6, 1.1].map((v) => v * p.curl);
      chain2(names[i], start, [l2 * 0.45, l2 * 0.32, l2 * 0.23], angles.map((a) => [sx, Math.cos(a), Math.sin(a)]), [rr2, rr2 * 0.91, rr2 * 0.77, rr2 * 0.63]);
    }
    const l = 0.059 * p.digitLength * p.length, rr = 0.0102 * p.digitThickness;
    chain2("thumb", [W * 0.58, L * 0.34, T * 0.12], [l * 0.52, l * 0.48], [[0.65 + p.thumb * 0.68, 0.95 - p.thumb * 0.28, 0.14 + p.curl * 0.2], [0.42 + p.thumb * 0.38, 0.86, 0.18 + p.curl * 0.65]], [rr, rr * 0.86, rr * 0.66]);
  } else {
    const W = 0.046 * p.width, L = 0.184 * p.length, T = 0.03 * p.thickness;
    ell("heel", [0, T * 0.76, L * 0.13], [W * 0.66, T * 0.76, L * 0.22]);
    ell("midfoot", [0, T * 0.65, L * 0.45], [W * 0.79, T * 0.58, L * 0.4]);
    ell("forefoot", [0, T * 0.5, L * 0.82], [W, T * 0.5, L * 0.25]);
    ell("ankle", [0, T * 1.35, L * 0.1], [W * 0.59, T * 1.12, L * 0.2]);
    anchor("attachment", [0, T * 1.8, L * 0.1]);
    const names = ["hallux", "second", "third", "fourth", "little"], xs = [0.69, 0.29, -0.09, -0.46, -0.78], lengths = [0.05, 0.052, 0.044, 0.036, 0.028], radii = [0.0106, 83e-4, 75e-4, 67e-4, 58e-4];
    for (let i = 0; i < 5; i++) {
      const len3 = lengths[i] * p.length * p.digitLength, rr = radii[i] * p.digitThickness;
      const sx = xs[i] * p.spread * 0.22 + (i === 0 ? p.thumb * 0.13 : 0), start = [W * xs[i], T * 0.43, L * (0.95 - 0.075 * Math.abs(xs[i]))];
      const fractions = i === 0 ? [0.58, 0.42] : [0.48, 0.3, 0.22], angles = fractions.map((_, j) => p.curl * (0.15 + 0.34 * j));
      chain2(names[i], start, fractions.map((v) => v * len3), angles.map((a) => [sx, -Math.sin(a) * 0.5, Math.cos(a)]), fractions.map((_, j) => rr * (1 - j * 0.12)).concat(rr * 0.67));
    }
  }
  return { recipe: r, volumes, anchors, digits, units: "metres" };
}
function generateAppendage(input, claw = 0) {
  const v = buildAppendageVolumes(input);
  if (!Number.isFinite(claw) || claw < 0 || claw > 1) throw Error("Invalid claw");
  if (claw > 0) for (const { points, name: name2 } of v.digits) {
    const tip = points.at(-1), prev = points.at(-2), len3 = Math.hypot(...sub3(tip, prev));
    const mid = tip.map((x, i) => x + (x - prev[i]) * 0.019 * claw / len3);
    const end = mid.map((x, i) => x + [0, 0.011, 0.018][i] * claw);
    v.volumes.push(taperedCapsule(tip, mid, 5e-3, 38e-4, name2 + "_claw"), taperedCapsule(mid, end, 38e-4, 16e-4, name2 + "_point"));
    v.anchors[name2 + "_tip"] = end;
  }
  const mesh = fuseVolumes(v.volumes, { resolution: v.recipe.resolution, blend: 15e-4 * v.recipe.scale });
  mesh.name = v.recipe.side + "_" + v.recipe.kind;
  const audit = auditSurface(mesh);
  return { segments: [mesh], anchors: v.anchors, digits: v.digits, recipe: v.recipe, units: "metres", topology: "implicit-fused-appendage", rigged: false, audit };
}

// studio/head.js
var head_exports = {};
__export(head_exports, {
  FACE_LABELS: () => FACE_LABELS,
  FACE_RANGES: () => FACE_RANGES,
  FIT_LABELS: () => FIT_LABELS,
  FIT_RANGES: () => FIT_RANGES,
  HEAD_LABELS: () => HEAD_LABELS,
  HEAD_PARAMS: () => HEAD_PARAMS,
  POSE_LABELS: () => POSE_LABELS,
  POSE_RANGES: () => POSE_RANGES,
  SKULL_LABELS: () => SKULL_LABELS,
  SKULL_RANGES: () => SKULL_RANGES,
  TISSUE_LABELS: () => TISSUE_LABELS,
  TISSUE_RANGES: () => TISSUE_RANGES,
  buildHeadVolumes: () => buildHeadVolumes,
  createHeadRecipe: () => createHeadRecipe,
  faceMorphTargets: () => faceMorphTargets,
  generateFaceLayers: () => generateFaceLayers,
  generateFacialTissue: () => generateFacialTissue,
  generateHead: () => generateHead,
  generateSkull: () => generateSkull,
  normalizeFace: () => normalizeFace,
  normalizeFit: () => normalizeFit,
  normalizeHeadRecipe: () => normalizeHeadRecipe,
  normalizePose: () => normalizePose,
  normalizeSkull: () => normalizeSkull,
  normalizeTissue: () => normalizeTissue
});

// studio/cranioface.js
var FACE_RANGES = {
  enabled: [0, 1, 0],
  vault: [0.85, 1.15, 1],
  forehead: [0.8, 1.2, 1],
  temple: [0.8, 1.15, 1],
  zygoma: [0.8, 1.2, 1],
  jawAngle: [0.8, 1.2, 1],
  chinDepth: [0.7, 1.25, 1],
  orbitalDepth: [0.8, 1.2, 1],
  lidOpening: [0.75, 1.15, 1],
  browRidge: [0.7, 1.3, 1],
  bridge: [0.75, 1.25, 1],
  nasalTip: [0.75, 1.25, 1],
  ala: [0.8, 1.2, 1],
  muzzle: [0.8, 1.15, 1],
  lipShape: [0.75, 1.25, 1],
  cheekFat: [0.7, 1.25, 1],
  masseter: [0.75, 1.2, 1],
  earProjection: [0.8, 1.2, 1],
  planes: [0, 1, 0.45]
};
var FACE_LABELS = { enabled: "\u041D\u043E\u0432\u044B\u0439 \u0430\u043D\u0430\u0442\u043E\u043C\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C (1 = \u0432\u043A\u043B.)", vault: "\u0412\u044B\u0441\u043E\u0442\u0430 \u0441\u0432\u043E\u0434\u0430 \u0447\u0435\u0440\u0435\u043F\u0430", forehead: "\u041D\u0430\u043A\u043B\u043E\u043D \u0438 \u0432\u044B\u0441\u0442\u0443\u043F \u043B\u0431\u0430", temple: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0432\u0438\u0441\u043A\u043E\u0432", zygoma: "\u0421\u043A\u0443\u043B\u043E\u0432\u044B\u0435 \u0434\u0443\u0433\u0438", jawAngle: "\u0423\u0433\u043E\u043B \u0438 \u0448\u0438\u0440\u0438\u043D\u0430 \u0447\u0435\u043B\u044E\u0441\u0442\u0438", chinDepth: "\u0412\u044B\u0441\u0442\u0443\u043F \u043F\u043E\u0434\u0431\u043E\u0440\u043E\u0434\u043A\u0430", orbitalDepth: "\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0433\u043B\u0430\u0437\u043D\u0438\u0446", lidOpening: "\u0420\u0430\u0441\u043A\u0440\u044B\u0442\u0438\u0435 \u0432\u0435\u043A", browRidge: "\u041D\u0430\u0434\u0431\u0440\u043E\u0432\u043D\u044B\u0435 \u0434\u0443\u0433\u0438", bridge: "\u041F\u0435\u0440\u0435\u043D\u043E\u0441\u0438\u0446\u0430", nasalTip: "\u041A\u043E\u043D\u0447\u0438\u043A \u043D\u043E\u0441\u0430", ala: "\u041A\u0440\u044B\u043B\u044C\u044F \u043D\u043E\u0441\u0430", muzzle: "\u041E\u0431\u044A\u0451\u043C \u0432\u043E\u043A\u0440\u0443\u0433 \u0440\u0442\u0430", lipShape: "\u0424\u043E\u0440\u043C\u0430 \u0433\u0443\u0431", cheekFat: "\u041C\u044F\u0433\u043A\u0438\u0435 \u0442\u043A\u0430\u043D\u0438 \u0449\u0451\u043A", masseter: "\u0416\u0435\u0432\u0430\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u043C\u044B\u0448\u0446\u0430", earProjection: "\u0412\u044B\u0441\u0442\u0443\u043F \u0443\u0448\u0435\u0439", planes: "\u0425\u0443\u0434\u043E\u0436\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u0430\u044F \u043F\u043B\u043E\u0441\u043A\u043E\u0441\u0442\u043D\u043E\u0441\u0442\u044C" };
function normalizeFace(input = {}) {
  if (!input || Array.isArray(input) || typeof input !== "object") throw Error("Invalid cranioface profile");
  for (const k of Object.keys(input)) if (!Object.hasOwn(FACE_RANGES, k)) throw Error("Unknown cranioface parameter " + k);
  return Object.fromEntries(Object.entries(FACE_RANGES).map(([k, [lo, hi, def]]) => {
    const v = input[k] ?? def;
    if (!Number.isFinite(v) || v < lo || v > hi || k === "enabled" && ![0, 1].includes(v)) throw Error("Invalid cranioface parameter " + k);
    return [k, v];
  }));
}
var clamp3 = (v, a, b) => Math.max(a, Math.min(b, v));
function slopes(xs, ys) {
  const h = xs.slice(1).map((x, i) => x - xs[i]), d = h.map((x, i) => (ys[i + 1] - ys[i]) / x);
  const m = [d[0]];
  for (let i = 1; i < ys.length - 1; i++) {
    const a = d[i - 1], b = d[i];
    m.push(a * b <= 0 ? 0 : 3 * (h[i] + h[i - 1]) / ((2 * h[i] + h[i - 1]) / a + (h[i] + 2 * h[i - 1]) / b));
  }
  m.push(d.at(-1));
  return m;
}
function curve(xs, ys) {
  const m = slopes(xs, ys);
  return (i, t) => {
    const h = xs[i + 1] - xs[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}
function loft(rows2, planes, name2) {
  const min = [-Math.max(...rows2.map((r) => r[1])), rows2[0][0], Math.min(...rows2.map((r) => r[2]))];
  const max = [-min[0], rows2.at(-1)[0], Math.max(...rows2.map((r) => r[3]))];
  const xs = rows2.map((r) => r[0]), width = curve(xs, rows2.map((r) => r[1] ** 2)), center = curve(xs, rows2.map((r) => (r[2] + r[3]) * 0.5)), depth2 = curve(xs, rows2.map((r) => ((r[3] - r[2]) * 0.5) ** 2));
  return { name: name2, min, max, distance(x, y, z) {
    const yy = clamp3(y, min[1], max[1]);
    let i = 0;
    while (i < rows2.length - 2 && yy > rows2[i + 1][0]) i++;
    const t = (yy - xs[i]) / (xs[i + 1] - xs[i]);
    const w = Math.sqrt(Math.max(1e-10, width(i, t))), mid = center(i, t), depth = Math.sqrt(Math.max(1e-10, depth2(i, t))), exponent = 2 + planes * 0.65;
    const u = Math.abs(x / w), v = Math.abs((z - mid) / depth);
    const radial = ((u ** exponent + v ** exponent) ** (1 / exponent) - 1) * Math.min(w, depth);
    const cap = Math.max(min[1] - y, y - max[1]);
    return Math.hypot(Math.max(radial, 0), Math.max(cap, 0)) + Math.min(Math.max(radial, cap), 0);
  } };
}
function buildCranioface(r, input) {
  const q = normalizeFace(input), p = r.parameters, S = r.scale, Y = p.height;
  const sx = (x) => x * S, sy = (y) => y * S * Y, pt = (a) => [sx(a[0]), sy(a[1]), sx(a[2])];
  const vol = (n2, c, rad) => ellipsoidVolume(pt(c), pt(rad), n2);
  const beam = (n2, a, b, x, y) => taperedCapsule(pt(a), pt(b), sx(x), sx(y), n2);
  const W = p.craniumWidth, D = p.craniumDepth, J = p.jawWidth * q.jawAngle;
  const vault = (y) => y > 0.16 ? 0.16 + (y - 0.16) * q.vault : y;
  const row = (y, w, b, f) => [sy(vault(y)), sx(w), sx(b), sx(f)];
  const rows2 = [
    [-0.018, 0.027, -0.045, 0.012],
    [2e-3, 0.039, -0.055, 0.033],
    [0.023, 0.039 * p.chin, -0.062, 0.056 * q.chinDepth],
    [0.043, 0.052 * J, -0.069, 0.063 * q.chinDepth],
    [0.064, 0.058 * J, -0.077, 0.067 * q.muzzle],
    [0.087, 0.063 * W, -0.08 * D, 0.07 * q.muzzle],
    [0.111, 0.07 * W * q.zygoma, -0.084 * D, 0.068],
    [0.139, 0.07 * W * q.temple, -0.086 * D, 0.064],
    [0.16, 0.069 * W * q.temple, -0.086 * D, 0.067 * q.forehead],
    [0.182, 0.067 * W, -0.082 * D, 0.066 * q.forehead],
    [0.204, 0.056 * W, -0.07 * D, 0.055 * q.forehead],
    [0.225, 0.035 * W, -0.05 * D, 0.036],
    [0.244, 8e-4 * W, -6e-3, -4e-3]
  ];
  const skinCore = loft(rows2.map((x) => row(...x)), q.planes, "facial_envelope");
  const skullRows = rows2.slice(4).map(([y, w, b, f]) => row(y, w * 0.88, b * 0.9, f * 0.85));
  const cranial = loft(skullRows, q.planes * 0.6, "cranial_vault");
  const skullPositive = [cranial], skullCuts = [], jaw = [], positive = [skinCore], cutters = [], eyes = [], anchors = {}, muscleVolumes = [];
  const add3 = (n2, c, rad) => positive.push(vol(n2, c, rad));
  const cut = (n2, c, rad) => cutters.push(vol(n2, c, rad));
  const mark = (n2, v) => anchors[n2] = pt(v);
  const nx = 0.035 * p.eyeSpacing, ey = 0.139, ez = 0.05 + (1 - q.orbitalDepth) * 0.018, er = 0.012 * p.eyeSize;
  mark("neck_attachment", [0, 0, -0.015]);
  mark("chin", [0, 0.023, 0.056 * q.chinDepth]);
  mark("vertex", [0, vault(0.244), -5e-3]);
  mark("jaw_pivot", [0, 0.092, -0.018]);
  mark("nasion", [0, 0.148, 0.064]);
  mark("subnasale", [0, 0.088, 0.083]);
  const mw = 0.029 * p.mouthWidth, lipZ = 0.065 * q.muzzle;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", x = (v) => sign * v;
    const eye = [x(nx), ey, ez];
    const zyg = [x(0.052 * q.zygoma * W), 0.115, 0.037];
    const gon = [x(0.044 * J), 0.058, -9e-3], condyle = [x(0.047 * J), 0.094, -0.017];
    mark(side + "_eye_center", eye);
    mark(side + "_zygoma", zyg);
    mark(side + "_gonion", gon);
    mark(side + "_condyle", condyle);
    mark(side + "_inner_canthus", [x(nx - er * 0.93), ey, ez + 9e-3]);
    mark(side + "_outer_canthus", [x(nx + er * 0.93), ey, ez + 8e-3]);
    mark(side + "_brow", [x(nx), 0.156, 0.064]);
    skullPositive.push(vol(side + "_zygomatic_bone", [zyg[0] * 0.91, zyg[1], zyg[2] - 9e-3], [0.014, 0.014, 0.025]));
    skullCuts.push(vol(side + "_bony_orbit", [x(nx), ey, ez + 0.01], [er * 1.65, er * 1.45, 0.035]));
    jaw.push(beam(side + "_ramus", condyle, gon, 0.012, 0.014), beam(side + "_mandible", gon, [x(0.015 * p.chin), 0.03, 0.038 * q.chinDepth], 0.014, 0.012));
    const mass = vol(side + "_masseter", [x(0.045 * J), 0.079, 6e-3], [0.014 * q.masseter, 0.03, 0.028]);
    const cheek = vol(side + "_buccal", [x(0.039 * W), 0.104, 0.031], [0.022 * q.cheekFat, 0.028, 0.031]);
    muscleVolumes.push(mass, cheek);
    positive.push(mass, cheek);
    add3(side + "_malar", [zyg[0] * 0.9, zyg[1], zyg[2] - 6e-3], [0.019, 0.02, 0.03]);
    add3(side + "_supraorbital", [x(nx), 0.157, 0.041], [0.027, 0.011 * q.browRidge, 0.034 * p.brow]);
    cut(side + "_orbit", [x(nx), ey, ez + 0.018], [er * 1.09, er * 0.69 * q.lidOpening, 0.025]);
    eyes.push({ name: side + "_eye", volume: vol(side + "_eye", eye, [er, er, er]) });
    const ear = [x(0.069 * W * q.earProjection), 0.111, -0.013];
    add3(side + "_ear", ear, [0.013 * p.earSize, 0.03 * p.earSize, 0.02 * p.earSize]);
    cut(side + "_concha", [ear[0] + x(6e-3), 0.112, -1e-3], [7e-3 * p.earSize, 0.016 * p.earSize, 0.012 * p.earSize]);
    mark(side + "_ear", ear);
    add3(side + "_ala", [x(0.01 * p.noseWidth), 0.094, 0.074], [0.01 * p.noseWidth * q.ala, 9e-3, 0.012]);
    mark(side + "_mouth_corner", [x(mw), 0.062, lipZ]);
    mark("mouth_" + side, [x(mw), 0.062, lipZ]);
  }
  add3("nasal_bridge", [0, 0.124, 0.065], [0.01 * p.noseWidth, 0.028 * p.noseLength, 0.014 * p.noseProjection * q.bridge]);
  const tip = 0.073 + 0.01 * p.noseProjection * q.nasalTip;
  add3("nasal_tip", [0, 0.099, tip], [0.01 * p.noseWidth, 0.011, 0.013 * p.noseProjection * q.nasalTip]);
  mark("nose_tip", [0, 0.099, tip + 0.015 * p.noseProjection * q.nasalTip]);
  add3("orbicularis_muzzle", [0, 0.061, lipZ - 8e-3], [mw * 1.12, 0.021, 0.015]);
  add3("upper_lip", [0, 0.067, lipZ + 4e-3], [mw, 6e-3 * p.lipVolume * q.lipShape, 0.011]);
  add3("lower_lip", [0, 0.056, lipZ + 4e-3], [mw * 0.94, 7e-3 * p.lipVolume * q.lipShape, 0.01]);
  cut("mouth_line", [0, 0.0615, lipZ + 0.016], [mw * 0.91, 24e-4, 0.019]);
  const skin = subtractVolumes(unionVolumes(positive, 6e-3 * S, "face_skin"), cutters, 7e-4 * S, "head_skin");
  const skull = subtractVolumes(unionVolumes(skullPositive, 3e-3 * S, "cranium"), skullCuts, 5e-4 * S, "skull_envelope");
  jaw.push(beam("mandibular_symphysis", [-0.015 * p.chin, 0.03, 0.038 * q.chinDepth], [0.015 * p.chin, 0.03, 0.038 * q.chinDepth], 0.012, 0.012));
  const mandible = unionVolumes(jaw, 4e-3 * S, "mandible_envelope");
  return { recipe: r, skin, eyes, anchors, units: "metres", diagnostic: { skull, mandible, muscleVolumes } };
}
function generateFaceLayers(r, input) {
  const h = buildCranioface(r, input), layers = [];
  for (const v of [h.diagnostic.skull, h.diagnostic.mandible, ...h.diagnostic.muscleVolumes]) {
    const mesh = fuseVolumes([v], { resolution: v.name.endsWith("envelope") ? 84 : 48, blend: 0 });
    mesh.name = v.name;
    layers.push(mesh);
  }
  return { segments: layers, audits: layers.map((m) => ({ name: m.name, ...auditSurface(m) })), anchors: h.anchors, diagnosticOnly: true };
}

// studio/skull.js
var SKULL_RANGES = { archWidth: [0.85, 1.15, 1], archDepth: [0.85, 1.15, 1], orbitSize: [0.9, 1.12, 1], ramusWidth: [0.85, 1.2, 1], jawOpen: [0, 32, 0], fang: [0, 1, 0] };
var SKULL_LABELS = { archWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0437\u0443\u0431\u043D\u043E\u0439 \u0434\u0443\u0433\u0438", archDepth: "\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0437\u0443\u0431\u043D\u043E\u0439 \u0434\u0443\u0433\u0438", orbitSize: "\u0420\u0430\u0437\u043C\u0435\u0440 \u043A\u043E\u0441\u0442\u043D\u044B\u0445 \u0433\u043B\u0430\u0437\u043D\u0438\u0446", ramusWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0432\u0435\u0442\u0432\u0438 \u0447\u0435\u043B\u044E\u0441\u0442\u0438", jawOpen: "\u041E\u0442\u043A\u0440\u044B\u0442\u0438\u0435 \u0447\u0435\u043B\u044E\u0441\u0442\u0438, \xB0", fang: "\u0423\u0434\u043B\u0438\u043D\u0435\u043D\u0438\u0435 \u043A\u043B\u044B\u043A\u043E\u0432" };
function normalizeSkull(input = {}) {
  if (!input || Array.isArray(input) || typeof input !== "object") throw Error("Invalid skull recipe");
  for (const k of Object.keys(input)) if (!Object.hasOwn(SKULL_RANGES, k)) throw Error("Unknown skull parameter " + k);
  return Object.fromEntries(Object.entries(SKULL_RANGES).map(([k, [lo, hi, def]]) => {
    const v = input[k] ?? def;
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Invalid skull parameter " + k);
    return [k, v];
  }));
}
var clamp4 = (x, a, b) => Math.max(a, Math.min(b, x));
var lerp3 = (a, b, t) => a + (b - a) * t;
var norm2 = (a) => Math.hypot(...a);
var sub4 = (a, b) => a.map((v, i) => v - b[i]);
function rail(name2, points, widths2, heights) {
  const pad = Math.max(...widths2, ...heights), min = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])) - pad), max = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])) + pad);
  const links = points.slice(1).map((b, i) => {
    const a = points[i], d = sub4(b, a), l2 = d.reduce((s, v) => s + v * v, 0), h = Math.hypot(d[0], d[2]) || 1;
    return { a, d, l2, n: [-d[2] / h, 0, d[0] / h], w0: widths2[i], w1: widths2[i + 1], h0: heights[i], h1: heights[i + 1] };
  });
  return { name: name2, min, max, distance(x, y, z) {
    let best = Infinity;
    for (const l of links) {
      const a = x - l.a[0], b = y - l.a[1], c = z - l.a[2], t = clamp4((a * l.d[0] + b * l.d[1] + c * l.d[2]) / l.l2, 0, 1), u = a - l.d[0] * t, v = b - l.d[1] * t, w = c - l.d[2] * t;
      const rx = lerp3(l.w0, l.w1, t), ry = lerp3(l.h0, l.h1, t);
      const side = u * l.n[0] + w * l.n[2], along = Math.sqrt(Math.max(0, u * u + w * w - side * side));
      best = Math.min(best, (Math.hypot(side / rx, v / ry, along / rx) - 1) * Math.min(rx, ry));
    }
    return best;
  } };
}
function crown(name2, c, tan, radii, power) {
  const n2 = [-tan[1], tan[0]], pad = Math.max(...radii);
  return { name: name2, min: c.map((v) => v - pad), max: c.map((v) => v + pad), distance(x, y, z) {
    x -= c[0];
    y -= c[1];
    z -= c[2];
    const u = Math.abs((x * tan[0] + z * tan[1]) / radii[0]), v = Math.abs(y / radii[1]), w = Math.abs((x * n2[0] + z * n2[1]) / radii[2]);
    return ((u ** power + v ** power + w ** power) ** (1 / power) - 1) * Math.min(...radii);
  } };
}
function buildSkull(r, input = r.skull) {
  const p = r.parameters, q = normalizeFace(r.face), s = normalizeSkull(input), S = r.scale, Y = p.height, W = p.craniumWidth, D = p.craniumDepth, J = p.jawWidth * q.jawAngle;
  const frame2 = buildCranioface(r, q), pt = (a) => [a[0] * S, a[1] * S * Y, a[2] * S], ell = (n2, c, rad) => ellipsoidVolume(pt(c), pt(rad), n2);
  const arch = (t, lower2 = false) => [0.031 * s.archWidth * (lower2 ? 0.94 : 1) * Math.sin(t), 0, 0.02 + 0.039 * s.archDepth * Math.cos(t) - (lower2 ? 15e-4 : 0)];
  const ring = (name2, y, lower2, w, h) => {
    const W2 = 0.031 * s.archWidth * (lower2 ? 0.94 : 1), D2 = 0.039 * s.archDepth, Z = 0.02 - (lower2 ? 15e-4 : 0), pad = Math.max(w, h) * 1.4;
    return { name: name2, min: pt([-W2 - pad, y - pad, Z - D2 * 0.38 - pad]), max: pt([W2 + pad, y + pad, Z + D2 + pad]), distance(x, yy, z) {
      x /= S;
      yy /= S * Y;
      z /= S;
      const t = clamp4(Math.atan2(x / W2, (z - Z) / D2), -1.95, 1.95), a = arch(t, lower2), ch = Math.max(0, Math.cos(t));
      const cy = y - (lower2 ? 2e-3 * ch : 0), height = h * (lower2 ? 1 + 0.24 * ch : 1);
      return (Math.hypot((x - a[0]) / w, (z - a[2]) / w, (yy - cy) / height) - 1) * Math.min(w * S, height * S * Y);
    } };
  };
  const regions = [], cutters = [], mand = [], teeth = [], anchors = { ...frame2.anchors };
  const add3 = (n2, c, rad) => regions.push(ell(n2, c, rad)), cut = (n2, c, rad) => cutters.push(ell(n2, c, rad));
  const vaultY = (y) => y > 0.16 ? 0.16 + (y - 0.16) * q.vault : y;
  const cranialRows = [[0.081, 2e-3, -0.046, -0.04], [0.087, 0.024, -0.065, -0.01], [0.099, 0.044, -0.078, 9e-3], [0.117, 0.051, -0.085, 0.035], [0.133, 0.059, -0.089, 0.051], [0.151, 0.066, -0.092, 0.058], [0.17, 0.067, -0.091, 0.058], [0.19, 0.062, -0.083, 0.055], [0.209, 0.051, -0.07, 0.045], [0.227, 0.03, -0.05, 0.024], [0.239, 8e-4, -0.021, -0.019]];
  regions.push(loft(cranialRows.map(([y, w, b, f]) => [vaultY(y) * S * Y, w * W * q.temple * S, b * D * S, f * q.forehead * S]), q.planes * 0.22, "cranial_vault_frontal_occipital"));
  add3("sphenoid_base", [0, 0.12, -0.012], [0.047 * W, 0.021, 0.037]);
  add3("occipital_base", [0, 0.1, -0.052 * D], [0.04 * W, 0.022, 0.035 * D]);
  cut("foramen_magnum", [0, 0.08, -0.045 * D], [0.014, 0.016, 0.018]);
  add3("nasal_bridge", [0, 0.142, 0.046], [9e-3, 0.014, 0.013]);
  const faceRows = [[0.068, 0.022, 5e-3, 0.044], [0.076, 0.034, -3e-3, 0.061], [0.09, 0.038, -6e-3, 0.061], [0.105, 0.046, -7e-3, 0.056], [0.119, 0.043, -4e-3, 0.048], [0.132, 0.025, 5e-3, 0.049], [0.142, 0.012, 0.014, 0.05], [0.15, 5e-3, 0.03, 0.041]];
  regions.push(loft(faceRows.map(([y, w, b, f]) => [y * S * Y, w * W * S, b * S, f * S]), 0.32, "maxillary_plate"));
  regions.push(ring("upper_alveolar_arch", 0.076, false, 68e-4, 75e-4));
  add3("hard_palate", [0, 0.078, 0.024], [0.03 * s.archWidth, 7e-3, 0.036 * s.archDepth]);
  mand.push(ring("mandibular_body", 0.041, true, 78e-4, 0.01));
  mand.push(ell("chin_symphysis", [0, 0.031, 0.02 + 0.035 * s.archDepth], [0.02 * p.chin, 0.01, 0.01]));
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", x = (v) => sign * v;
    const eye = frame2.anchors[side + "_eye_center"].map((v, i) => v / (i === 1 ? S * Y : S));
    const c = [x(0.049 * J), 0.101, -0.029], g2 = [x(0.049 * J), 0.048, -0.022];
    anchors[side + "_tmj"] = pt(c);
    anchors[side + "_jaw_angle"] = pt(g2);
    add3(side + "_temporal", [x(0.047 * W), 0.132, -0.034], [0.015, 0.019, 0.027]);
    add3(side + "_articular_eminence", [x(0.049 * J), 0.116, -0.024], [0.012, 0.013, 0.018]);
    cut(side + "_mandibular_fossa", [x(0.049 * J), 0.101, -0.029], [0.011, 0.01, 9e-3]);
    add3(side + "_supraorbital", [x(0.033), 0.157, 0.041], [0.026, 0.01 * q.browRidge, 0.019]);
    add3(side + "_zygomatic", [x(0.046 * W * q.zygoma), 0.122, 0.027], [0.016, 0.016, 0.023]);
    const ap = [pt([x(0.045 * W * q.zygoma), 0.121, 0.035]), pt([x(0.06 * W * q.zygoma), 0.125, 0.012]), pt([x(0.061 * W), 0.125, -0.018]), pt([x(0.054 * W), 0.128, -0.043])];
    regions.push(rail(side + "_zygomatic_arch", ap, [7e-3, 5e-3, 45e-4, 7e-3].map((v) => v * S), [0.01, 6e-3, 5e-3, 8e-3].map((v) => v * S * Y)));
    cut(side + "_orbit", [eye[0], eye[1] + 1e-3, eye[2] + 0.014], [0.022 * s.orbitSize, 0.0215 * s.orbitSize, 0.04]);
    cut(side + "_temporal_fossa", [x(0.058 * W), 0.1, -5e-3], [0.016, 0.016, 0.025]);
    const tail = arch(sign * 1.95, true);
    tail[1] = 0.04;
    mand.push(rail(side + "_body_to_angle", [pt(tail), pt([x(0.041 * J), 0.041, -5e-3]), pt(g2)], [8e-3, 75e-4, 8e-3].map((v) => v * S), [0.01, 0.011, 0.011].map((v) => v * S * Y)));
    mand.push(ell(side + "_ramus", [x(0.048 * J), 0.072, -0.021], [65e-4 * s.ramusWidth, 0.028, 0.015 * s.ramusWidth]));
    mand.push(ell(side + "_condyle", c, [0.01, 8e-3, 8e-3]), ell(side + "_coronoid", [x(0.048 * J), 0.097, -6e-3], [6e-3, 0.013, 8e-3]));
  }
  const nasalRows = [[0.093, 1e-3, 0.039, 0.084], [0.099, 0.01, 0.024, 0.094], [0.108, 0.014, 0.018, 0.1], [0.119, 0.012, 0.021, 0.1], [0.13, 8e-3, 0.027, 0.095], [0.139, 4e-3, 0.04, 0.085], [0.143, 1e-3, 0.052, 0.074]];
  cutters.push(loft(nasalRows.map(([y, w, b, f]) => [y * S * Y, w * S, b * S, f * S]), 0.3, "piriform_aperture"));
  const upper = subtractVolumes(unionVolumes(regions, 5e-3 * S, "upper_skull"), cutters, 7e-4 * S, "upper_skull");
  const lower = unionVolumes(mand, 45e-4 * S, "mandible");
  const angles = [0.125, 0.365, 0.6, 0.84, 1.08, 1.34, 1.64], types = ["central", "lateral", "canine", "premolar1", "premolar2", "molar1", "molar2"];
  for (const isLower of [false, true]) for (const sign of [-1, 1]) {
    for (let i = 0; i < angles.length; i++) {
      const t = angles[i] * sign, c = arch(t, isLower), a = arch(t - 1e-3, isLower), b = arch(t + 1e-3, isLower), v = sub4(b, a), l = Math.hypot(v[0], v[2]);
      const tangent = [v[0] / l, v[2] / l];
      const gap = Math.min(...[i > 0 ? angles[i - 1] : -angles[0], i < 6 ? angles[i + 1] : 1.94].map((t2) => norm2(sub4(c, arch(t2 * sign, isLower)))));
      const half = gap * 0.43, depth = i < 2 ? 33e-4 : i === 2 ? 38e-4 : i < 5 ? 42e-4 : 5e-3;
      const fang = i === 2 ? 6e-3 * s.fang : 0, y = isLower ? 0.0555 : 0.0655, vertical = 48e-4 + fang * 0.5;
      c[1] = y + (isLower ? 1 : -1) * fang * 0.5;
      const name2 = (isLower ? "lower" : "upper") + "_" + (sign < 0 ? "L" : "R") + "_" + types[i];
      const center = pt(c);
      const root = ell(name2 + "_root", [c[0], isLower ? 0.046 : 0.076, c[2]], [half * 0.62, 7e-3, depth * 0.7]);
      const tooth = crown(name2, center, tangent, [half * S, vertical * S * Y, depth * S], i === 2 ? 2 : 3.1);
      const neck = ell(name2 + "_neck", [c[0], isLower ? 0.051 : 0.071, c[2]], [half * 0.8, 45e-4, depth * 0.82]);
      teeth.push({ name: name2, lower: isLower, center, radius: half * S, volume: unionVolumes([tooth, neck, root], 6e-4 * S, name2) });
      anchors[name2 + "_center"] = center;
    }
  }
  const pivot = pt([0, 0.101, -0.029]);
  anchors.skull_jaw_pivot = pivot;
  return { recipe: { ...r, skull: s }, regions, mandibleRegions: mand, upper, lower, teeth, anchors, pivot, units: "metres" };
}
function generateSkull(r, input = r.skull) {
  const b = buildSkull(r, input), s = b.recipe.skull, segments = [];
  function make(v, resolution) {
    const m = fuseVolumes([v], { resolution, blend: 0 });
    m.name = v.name;
    return m;
  }
  segments.push(make(b.upper, Math.max(112, r.resolution)), make(b.lower, Math.max(84, r.resolution)));
  for (const t of b.teeth) segments.push(make(t.volume, 32));
  const angle = s.jawOpen * Math.PI / 180, co = Math.cos(angle), si = Math.sin(angle), p = b.pivot;
  const rotate = (q) => {
    const y = q[1] - p[1], z = q[2] - p[2];
    return [q[0], p[1] + co * y - si * z, p[2] + si * y + co * z];
  };
  if (angle) {
    for (const m of segments.filter((m2) => m2.name === "mandible" || m2.name.startsWith("lower_"))) for (let i = 0; i < m.positions.length; i += 3) {
      const q = rotate(m.positions.slice(i, i + 3));
      m.positions[i] = q[0];
      m.positions[i + 1] = q[1];
      m.positions[i + 2] = q[2];
    }
    for (const k of Object.keys(b.anchors)) if (k.startsWith("lower_") || k.endsWith("_jaw_angle")) b.anchors[k] = rotate(b.anchors[k]);
  }
  const audits = segments.map((m) => ({ name: m.name, ...auditSurface(m) }));
  return { recipe: b.recipe, segments, audits, anchors: b.anchors, units: "metres", regions: b.regions.map((v) => v.name), mandibleRegions: b.mandibleRegions.map((v) => v.name), diagnosticOnly: true, rigged: false };
}

// studio/face-muscles.js
var TISSUE_RANGES = { masseter: [0.65, 1.35, 1], temporalis: [0.65, 1.35, 1], cheek: [0.65, 1.35, 1], mouth: [0.65, 1.35, 1], orbit: [0.65, 1.35, 1], forehead: [0.65, 1.35, 1] };
var TISSUE_LABELS = { masseter: "\u0416\u0435\u0432\u0430\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u043C\u044B\u0448\u0446\u0430", temporalis: "\u0412\u0438\u0441\u043E\u0447\u043D\u0430\u044F \u043C\u044B\u0448\u0446\u0430", cheek: "\u0421\u043A\u0443\u043B\u043E\u0432\u044B\u0435 \u0438 \u0449\u0451\u0447\u043D\u044B\u0435 \u043C\u044B\u0448\u0446\u044B", mouth: "\u041C\u044B\u0448\u0446\u044B \u0433\u0443\u0431 \u0438 \u043F\u043E\u0434\u0431\u043E\u0440\u043E\u0434\u043A\u0430", orbit: "\u041A\u0440\u0443\u0433\u043E\u0432\u0430\u044F \u043C\u044B\u0448\u0446\u0430 \u0433\u043B\u0430\u0437\u0430", forehead: "\u041B\u043E\u0431\u043D\u0430\u044F \u043C\u044B\u0448\u0446\u0430" };
function normalizeTissue(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid tissue recipe");
  for (const k of Object.keys(input)) if (!Object.hasOwn(TISSUE_RANGES, k)) throw Error("Unknown tissue " + k);
  return Object.fromEntries(Object.entries(TISSUE_RANGES).map(([k, [lo, hi, d]]) => {
    const v = input[k] ?? d;
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Invalid tissue " + k);
    return [k, v];
  }));
}
var add2 = (a, b) => a.map((v, i) => v + b[i]);
var sub5 = (a, b) => a.map((v, i) => v - b[i]);
var mul2 = (a, s) => a.map((v) => v * s);
var len = (a) => Math.hypot(...a);
var unit3 = (a) => mul2(a, 1 / len(a));
var cross2 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var clamp5 = (x, a, b) => Math.max(a, Math.min(b, x));
var mix = (a, b, t) => add2(a, mul2(sub5(b, a), t));
function attachToBone(field, seed, direction, span) {
  const d = unit3(direction), outside = add2(seed, mul2(d, span));
  let a = outside, fa = field.distance(...a);
  if (fa <= 0) throw Error("Attachment ray starts inside " + field.name);
  for (let i = 1; i <= 128; i++) {
    const b = add2(outside, mul2(d, -2 * span * i / 128)), fb = field.distance(...b);
    if (fb <= 0 && fa > 0) {
      let lo = a, hi = b;
      for (let j = 0; j < 20; j++) {
        const m = mix(lo, hi, 0.5);
        if (field.distance(...m) > 0) lo = m;
        else hi = m;
      }
      return mix(lo, hi, 0.5);
    }
    a = b;
    fa = fb;
  }
  throw Error("Attachment ray missed " + field.name);
}
function sweepPath(name2, points, normal, width, depth, scale, closed = false) {
  const sides2 = 24, positions = [], indices = [], uv = [], N = points.length;
  for (let j = 0; j < N; j++) {
    const t = j / (N - 1), center = points[j];
    const axis = unit3(sub5(points[closed ? (j + 1) % N : Math.min(N - 1, j + 1)], points[closed ? (j + N - 1) % N : Math.max(0, j - 1)]));
    const u = unit3(cross2(axis, normal)), v = cross2(axis, u);
    const r = (closed ? 1 : 0.16 + 0.84 * Math.sin(Math.PI * t) ** 0.65) * scale;
    for (let i = 0; i < sides2; i++) {
      const phi = 2 * Math.PI * i / sides2;
      positions.push(...add2(center, add2(mul2(u, width * r * Math.cos(phi)), mul2(v, depth * r * Math.sin(phi)))));
      uv.push(i / sides2, t);
    }
  }
  for (let j = 0; j < (closed ? N : N - 1); j++) for (let i = 0; i < sides2; i++) {
    const x = j * sides2 + i, y = j * sides2 + (i + 1) % sides2, z = (j + 1) % N * sides2 + i, w = (j + 1) % N * sides2 + (i + 1) % sides2;
    indices.push(x, y, z, y, w, z);
  }
  if (!closed) for (const j of [0, N - 1]) {
    const n2 = positions.length / 3;
    positions.push(...points[j]);
    uv.push(0.5, j / (N - 1));
    for (let i = 0; i < sides2; i++) {
      const x = j * sides2 + i, y = j * sides2 + (i + 1) % sides2;
      indices.push(n2, ...j === 0 ? [y, x] : [x, y]);
    }
  }
  return { name: name2, mesh: { name: name2, positions, indices, uv } };
}
function fascicle(name2, a, b, c, normal, width, depth, scale, follow) {
  const points = Array.from({ length: 33 }, (_, i) => {
    const t = i / 32, p = add2(add2(mul2(a, (1 - t) ** 2), mul2(b, 2 * t * (1 - t))), mul2(c, t * t));
    return follow ? follow(p, t) : p;
  });
  return sweepPath(name2, points, normal, width, depth, scale);
}
function sphincter(name2, c, rx, ry, w, h, scale, follow) {
  const pts = Array.from({ length: 64 }, (_, i) => {
    const t = 2 * Math.PI * i / 64, p = add2(c, [rx * Math.cos(t), ry * Math.sin(t), 0]);
    return follow ? follow(p, t) : p;
  });
  return sweepPath(name2, pts, [0, 0, 1], w, h, scale, true);
}
function buildFacialTissue(r, input = r.tissue) {
  const cfg = normalizeTissue(input), s = buildSkull(r), h = buildCranioface(r, r.face), S = r.scale, Y = r.parameters.height;
  const pt = (a2) => [a2[0] * S, a2[1] * S * Y, a2[2] * S], a = s.anchors, items = [], links = [];
  const angle = s.recipe.skull.jawOpen * Math.PI / 180, co = Math.cos(angle), si = Math.sin(angle), p = s.pivot;
  const rotate = (q) => {
    const y = q[1] - p[1], z = q[2] - p[2];
    return [q[0], p[1] + co * y - si * z, p[2] + si * y + co * z];
  };
  const bind = (bone, seed, d) => attachToBone(bone, seed, d, 0.16 * S);
  const insert = (name2, group, origin, mid, end, normal, w, d, originType, endType) => {
    const target = endType === "mandible" ? rotate(end) : endType === "soft-lower" ? mix(end, rotate(end), 0.72) : endType === "soft-corner" ? mix(end, rotate(end), 0.32) : end;
    const control = add2(mid, mul2(sub5(target, end), 0.45));
    const follow = ["temporalis", "forehead"].includes(group) ? (p2, t) => {
      if (t === 0 || t === 1 || group === "temporalis" && t > 0.82) return p2;
      try {
        const surface = bind(s.upper, p2, normal), weight = Math.sin(Math.PI * t) ** 0.6 * (group === "temporalis" ? clamp5((0.82 - t) / 0.18, 0, 1) : 1);
        const offset = add2(surface, mul2(normal, d * S * 0.6));
        return mix(p2, offset, weight);
      } catch {
        return p2;
      }
    } : null;
    items.push({ name: name2, group, volume: fascicle(name2, origin, control, target, normal, w * S, d * S, cfg[group], follow) });
    links.push({
      name: name2,
      group,
      origin,
      insertion: target,
      restInsertion: end,
      originType,
      insertionType: endType,
      originResidual: originType === "upper" ? Math.abs(s.upper.distance(...origin)) : originType === "lower" ? Math.abs(s.lower.distance(...origin)) : null,
      restInsertionResidual: endType === "mandible" ? Math.abs(s.lower.distance(...end)) : null
    });
  };
  const upper = (q, d) => bind(s.upper, q, d), lower = (q, d) => bind(s.lower, q, d);
  const mouth = add2(mix(h.anchors.mouth_L, h.anchors.mouth_R, 0.5), pt([0, 0, 5e-3]));
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", x = (v) => sign * v, lat = [sign, 0, 0], front = [0, 0, 1], P = (u, y, z) => pt([x(u), y, z]);
    const eye = h.anchors[side + "_eye_center"], corner = add2(h.anchors[side + "_mouth_corner"], pt([0, 0, 4e-3]));
    const arch = upper(P(0.052, 0.124, 6e-3), lat), gon = lower(a[side + "_jaw_angle"], lat);
    insert(side + "_masseter", "masseter", arch, P(0.064, 0.085, -9e-3), gon, lat, 0.012, 55e-4, "upper", "mandible");
    const cor = lower(P(0.048, 0.094, -6e-3), lat);
    for (const [i, y, z] of [[0, 0.168, 5e-3], [1, 0.187, -0.025], [2, 0.165, -0.055]]) {
      const o2 = upper(P(0.052, y, z), lat);
      insert(side + "_temporalis_" + i, "temporalis", o2, add2(mix(o2, cor, 0.5), P(9e-3, 5e-3, 0)), cor, lat, 8e-3, 35e-4, "upper", "mandible");
    }
    const cheek = upper(P(0.046, 0.119, 0.032), front);
    insert(side + "_zygomaticus_major", "cheek", cheek, P(0.046, 0.097, 0.064), corner, front, 48e-4, 28e-4, "upper", "soft-corner");
    const minor = upper(P(0.035, 0.117, 0.034), front);
    insert(side + "_zygomaticus_minor", "cheek", minor, P(0.032, 0.096, 0.071), add2(mouth, P(0.018, 6e-3, 0)), front, 35e-4, 25e-4, "upper", "soft");
    const maxilla = upper(P(0.021, 0.101, 0.038), front);
    insert(side + "_levator_labii", "mouth", maxilla, P(0.022, 0.086, 0.076), add2(mouth, P(0.012, 6e-3, 0)), front, 4e-3, 25e-4, "upper", "soft");
    const buccal = upper(P(0.031, 0.084, 0.013), lat);
    insert(side + "_buccinator", "cheek", buccal, P(0.047, 0.076, 0.044), corner, front, 0.01, 35e-4, "upper", "soft-corner");
    const chin = lower(P(0.022, 0.039, 0.045), front);
    const o = rotate(chin), end = add2(mouth, P(0.014, -6e-3, 0));
    insert(side + "_depressor_labii", "mouth", o, add2(mix(o, end, 0.5), P(4e-3, 0, 6e-3)), end, front, 45e-4, 25e-4, "lower-moving", "soft-lower");
    const fr = upper(P(0.026, 0.2, 0.025), front), brow = add2(h.anchors[side + "_brow"], pt([0, 3e-3, 4e-3]));
    insert(side + "_frontalis", "forehead", fr, add2(mix(fr, brow, 0.5), P(4e-3, 0, 8e-3)), brow, front, 0.011, 23e-4, "upper", "soft");
    const center = add2(eye, pt([0, 0, 0.011])), er = 0.012 * r.parameters.eyeSize;
    items.push({ name: side + "_orbicularis_oculi", group: "orbit", volume: sphincter(side + "_orbicularis_oculi", center, er * 1.55 * S, er * 1.3 * S * Y, 35e-4 * S, 25e-4 * S, cfg.orbit, (p2) => {
      try {
        const q = bind(h.skin, p2, front);
        return [p2[0], p2[1], clamp5(q[2] - 2e-3 * S, p2[2] - 9e-3 * S, p2[2] + 9e-3 * S)];
      } catch {
        return p2;
      }
    }) });
  }
  const oralFollow = (p2, t) => {
    const y = Math.sin(t), w = y >= 0 ? 0.32 * (1 - y) : 0.32 - 0.6 * y;
    return mix(p2, rotate(p2), w);
  };
  items.push({ name: "orbicularis_oris", group: "mouth", volume: sphincter("orbicularis_oris", mouth, 0.03 * r.parameters.mouthWidth * S, 9e-3 * S * Y, 35e-4 * S, 32e-4 * S, cfg.mouth, oralFollow) });
  return { recipe: cfg, items, links, anchors: a, skull: s, skin: h.skin };
}
function generateFacialTissue(r, input = r.tissue, { includeSkull = true } = {}) {
  const b = buildFacialTissue(r, input), segments = [], audits = [];
  for (const item of b.items) {
    const m = item.volume.mesh;
    m.name = item.name;
    m.tissueGroup = item.group;
    segments.push(m);
    audits.push({ name: m.name, ...auditSurface(m) });
  }
  let samples = 0, outside = 0;
  if (!b.skull.recipe.skull.jawOpen) for (const m of segments) for (let i = 0; i < m.positions.length; i += 9) {
    samples++;
    if (b.skin.distance(...m.positions.slice(i, i + 3)) > 0) outside++;
  }
  const report = { muscles: segments.length, attachments: b.links.length, skinSamples: samples, skinOutsideSamples: outside, skinFitted: false, physics: false };
  const bones = includeSkull ? generateSkull(r) : null;
  return { segments: includeSkull ? [...bones.segments, ...segments] : segments, audits: includeSkull ? [...bones.audits, ...audits] : audits, links: b.links, report, recipe: b.recipe, units: "metres", diagnosticOnly: true };
}

// studio/head-fit.js
var FIT_RANGES = { enabled: [0, 1, 0], thickness: [2, 8, 4], cheekPlane: [0, 1, 0.55], noseForm: [0.75, 1.25, 1], lipForm: [0.75, 1.25, 1], eyeOpening: [0.75, 1.25, 1] };
var POSE_RANGES = { browL: [-1, 1, 0], browR: [-1, 1, 0], cornerL: [-1, 1, 0], cornerR: [-1, 1, 0] };
var FIT_LABELS = { enabled: "\u0410\u043D\u0430\u0442\u043E\u043C\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u043A\u043E\u043D\u0444\u043E\u0440\u043C H4", thickness: "\u041F\u043E\u043A\u0440\u043E\u0432 \u043D\u0430\u0434 \u043A\u043E\u0441\u0442\u044C\u044E, \u043C\u043C", cheekPlane: "\u0412\u044B\u0440\u0430\u0436\u0435\u043D\u043D\u043E\u0441\u0442\u044C \u0441\u043A\u0443\u043B", noseForm: "\u0424\u043E\u0440\u043C\u0430 \u043D\u043E\u0441\u0430", lipForm: "\u0420\u0435\u043B\u044C\u0435\u0444 \u0433\u0443\u0431", eyeOpening: "\u0420\u0430\u0441\u043A\u0440\u044B\u0442\u0438\u0435 \u0433\u043B\u0430\u0437" };
var POSE_LABELS = { browL: "\u041B\u0435\u0432\u0430\u044F \u0431\u0440\u043E\u0432\u044C", browR: "\u041F\u0440\u0430\u0432\u0430\u044F \u0431\u0440\u043E\u0432\u044C", cornerL: "\u041B\u0435\u0432\u044B\u0439 \u0443\u0433\u043E\u043B \u0440\u0442\u0430", cornerR: "\u041F\u0440\u0430\u0432\u044B\u0439 \u0443\u0433\u043E\u043B \u0440\u0442\u0430" };
function normalize(input, ranges2) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid H4 profile");
  for (const k of Object.keys(input)) if (!Object.hasOwn(ranges2, k)) throw Error("Unknown H4 control " + k);
  return Object.fromEntries(Object.entries(ranges2).map(([k, [lo, hi, d]]) => {
    const v = input[k] ?? d;
    if (!Number.isFinite(v) || v < lo || v > hi || k === "enabled" && ![0, 1].includes(v)) throw Error("Invalid H4 control " + k);
    return [k, v];
  }));
}
var normalizeFit = (input = {}) => normalize(input, FIT_RANGES);
var normalizePose = (input = {}) => normalize(input, POSE_RANGES);
var clamp6 = (v, a, b) => Math.max(a, Math.min(b, v));
var smooth = (t) => {
  t = clamp6(t, 0, 1);
  return t * t * (3 - 2 * t);
};
var g = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
function boundary(v, seed, axis, sign, S) {
  let p = seed.slice();
  for (let i = 0; i <= 100; i++) {
    p[axis] = sign * S * (0.15 - 15e-4 * i);
    if (v.distance(...p) <= 0) return p[axis];
  }
  return null;
}
function buildFittedHead(r) {
  const q = normalizeFace(r.face), f = normalizeFit(r.fit), p = r.parameters, S = r.scale, Y = p.height;
  const b = buildSkull({ ...r, skull: { ...r.skull, jawOpen: 0 } }), pt = (a) => [a[0] * S, a[1] * S * Y, a[2] * S];
  const W = p.craniumWidth, D = p.craniumDepth, J = p.jawWidth * q.jawAngle;
  const rows2 = [[-0.02, 0.03, -0.049, 0.021], [5e-3, 0.038, -0.052, 0.035], [0.023, 0.04 * p.chin, -0.057, 0.064 * q.chinDepth], [0.042, 0.052 * J, -0.069, 0.072 * q.chinDepth], [0.064, 0.057 * J, -0.08 * D, 0.073 * q.muzzle], [0.087, 0.06 * W, -0.088 * D, 0.071], [0.11, 0.07 * W * q.zygoma, -0.094 * D, 0.073], [0.133, 0.067 * W * q.temple, -0.094 * D, 0.068], [0.153, 0.065 * W * q.temple, -0.092 * D, 0.066 * q.forehead], [0.174, 0.065 * W, -0.092 * D, 0.066 * q.forehead], [0.195, 0.06 * W, -0.082 * D, 0.06 * q.forehead], [0.215, 0.046 * W, -0.07 * D, 0.047], [0.233, 0.03 * W, -0.047 * D, 0.025], [0.243, 0.016 * W, -0.032 * D, 2e-3], [0.248, 1e-3, -0.017, -0.015]];
  const guides = [];
  const margin = f.thickness * 1e-3 * S;
  for (const row of rows2) {
    const y = row[0];
    if (y < 0.022 || y > 0.233) continue;
    const bone = y < 0.065 ? b.lower : b.upper, yy = y * S * Y, mid = (row[2] + row[3]) * 0.5 * S;
    const side = Math.max(...[-0.035, 0, 0.025].map((z) => boundary(bone, [0, yy, z * S], 0, 1, S) ?? 0));
    const rear = boundary(bone, [0, yy, 0], 2, -1, S);
    const front = y >= 0.153 || y < 0.065 ? boundary(bone, [0, yy, 0], 2, 1, S) : null;
    const old = row.slice();
    if (side > 0) row[1] = Math.max(row[1], (side + margin) / S);
    if (rear !== null) row[2] = Math.min(row[2], (rear - margin) / S);
    if (front !== null) row[3] = Math.max(row[3], (front + margin) / S);
    guides.push({ y, original: old.slice(1), fitted: row.slice(1), boneSide: side, boneRear: rear, boneFront: front });
  }
  const base = loft(rows2.map(([y, w, back, front]) => [y * S * Y, w * S, back * S, front * S]), 0.32, "fitted_core");
  const nx = 0.035 * p.eyeSpacing, ey = 0.139, ez = 0.05 + (1 - q.orbitalDepth) * 0.018, er = 0.012 * p.eyeSize, mw = 0.028 * p.mouthWidth;
  const mouthY = 0.063, mouthZ = 0.073 * q.muzzle;
  function relief(x, y) {
    const X = Math.abs(x), E = p.eyeSize, dx = X - nx;
    let z = 0;
    z += 35e-4 * p.brow * q.browRidge * g(X, y, nx, 0.159, 0.027, 9e-3);
    z -= 28e-4 * g(X, y, nx, 0.139, 0.0175 * E, 0.0125 * E);
    z += 45e-4 * f.cheekPlane * q.zygoma * g(X, y, 0.044 * W, 0.113, 0.025, 0.018);
    z -= 55e-4 * f.cheekPlane * g(X, y, 0.05 * W, 0.081, 0.017, 0.024);
    z += 0.0105 * p.noseProjection * q.bridge * f.noseForm * g(x, y, 0, 0.124, 0.01 * p.noseWidth, 0.025 * p.noseLength);
    z += 0.016 * p.noseProjection * q.nasalTip * f.noseForm * g(x, y, 0, 0.101, 0.013 * p.noseWidth, 0.013);
    z += 0.01 * q.ala * f.noseForm * g(X, y, 0.011 * p.noseWidth, 0.094, 8e-3 * p.noseWidth, 8e-3);
    z -= 28e-4 * g(x, y, 0, 0.081, 5e-3, 9e-3);
    const u = clamp6(X / mw, 0, 1), lipEnvelope = Math.exp(-((X / (mw * 0.82)) ** 4));
    const seam = mouthY + 16e-4 * u * u;
    const cupid = 19e-4 * Math.exp(-(((X - 8e-3) / 5e-3) ** 2));
    z += lipEnvelope * 4e-3 * p.lipVolume * f.lipForm * Math.exp(-(((y - seam - 32e-4 - cupid) / 42e-4) ** 2));
    z += lipEnvelope * 48e-4 * p.lipVolume * f.lipForm * Math.exp(-(((y - seam + 53e-4) / 48e-4) ** 2));
    z -= lipEnvelope * 36e-4 * Math.exp(-(((y - seam) / 19e-4) ** 2));
    z -= 25e-4 * g(x, y, 0, 0.045, 0.022, 55e-4);
    return z;
  }
  const field = { name: "face_conform", min: base.min.slice(), max: base.max.map((v, i) => i === 2 ? v + 0.045 * S : v), distance(x, y, z) {
    const gate = smooth((z / S + 5e-3) / 0.045);
    return base.distance(x, y, z - relief(x / S, y / (S * Y)) * S * gate);
  } };
  const ell = (name2, c, v) => ellipsoidVolume(pt(c), pt(v), name2), positive = [field], cutters = [], eyes = [], anchors = { ...b.anchors };
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", cx = sign * nx, w = er * 1.03, h = er * 0.37 * f.eyeOpening * q.lidOpening;
    positive.push(ell(side + "_eyelid_envelope", [cx, ey, ez - 1e-3], [er * 1.82, er * 1.56, er * 1.19]));
    const center = pt([cx, ey, ez + 0.02]), r2 = [w * S, h * S * Y, 0.022 * S];
    cutters.push({ name: side + "_almond", min: center.map((v, i) => v - r2[i] * 1.3), max: center.map((v, i) => v + r2[i] * 1.3), distance(x, y, z) {
      const u = (x - center[0]) / r2[0], v = (y - center[1]) / r2[1], d = (z - center[2]) / r2[2];
      return (Math.sqrt(u * u + (Math.abs(v) + 0.2 * Math.abs(u)) ** 2 + d * d) - 1) * Math.min(...r2);
    } });
    eyes.push({ name: side + "_eye", volume: ell(side + "_eye", [cx, ey, ez], [er, er, er]) });
    anchors[side + "_eye_center"] = pt([cx, ey, ez]);
    const ear = [sign * 0.071 * W * q.earProjection, 0.112, -0.014];
    positive.push(ell(side + "_ear", ear, [0.01 * p.earSize, 0.028 * p.earSize, 0.015 * p.earSize]));
    cutters.push(ell(side + "_concha", [ear[0] + sign * 6e-3, 0.113, -7e-3], [5e-3 * p.earSize, 0.016 * p.earSize, 9e-3 * p.earSize]));
    cutters.push(ell(side + "_nostril", [sign * 0.01 * p.noseWidth, 0.092, 0.082], [36e-4 * p.noseWidth, 32e-4, 6e-3]));
    anchors["mouth_" + side] = pt([sign * mw, mouthY + 16e-4, mouthZ]);
    anchors[side + "_brow"] = pt([cx, 0.159, 0.065]);
    anchors[side + "_mouth_corner"] = anchors["mouth_" + side];
  }
  anchors.neck_attachment = pt([0, 0, -0.015]);
  anchors.nose_tip = pt([0, 0.101, 0.093]);
  anchors.chin = pt([0, 0.023, 0.064]);
  return { recipe: r, skin: subtractVolumes(unionVolumes(positive, 45e-4 * S, "fit_skin"), cutters, 65e-5 * S, "head_skin"), eyes, anchors, units: "metres", fitReport: { samples: guides.length, adjusted: guides.filter((g2) => g2.original.some((v, i) => Math.abs(v - g2.fitted[i]) > 1e-8)).length, guides, fullContainment: false } };
}
function poseHead(mesh, r, anchors) {
  const cfg = normalizePose(r.pose);
  if (Object.values(cfg).every((v) => v === 0)) return mesh;
  const S = r.scale, Y = r.parameters.height, positions = mesh.positions.slice(), ops = [];
  for (const side of ["L", "R"]) {
    const sign = side === "L" ? -1 : 1;
    ops.push({ c: anchors[side + "_brow"], radius: [0.027 * S, 0.023 * S * Y, 0.032 * S], delta: [0, cfg["brow" + side] * 5e-3 * S * Y, 0] }, { c: anchors[side + "_mouth_corner"], radius: [0.026 * S, 0.025 * S * Y, 0.034 * S], delta: [sign * cfg["corner" + side] * 2e-3 * S, cfg["corner" + side] * 5e-3 * S * Y, 0] });
  }
  for (let i = 0; i < positions.length; i += 3) {
    const p = mesh.positions.slice(i, i + 3);
    for (const op of ops) {
      let a2 = 1;
      for (let k = 0; k < 3; k++) a2 -= ((p[k] - op.c[k]) / op.radius[k]) ** 2;
      if (a2 <= 0) continue;
      for (let k = 0; k < 3; k++) positions[i + k] += op.delta[k] * a2 * a2 * a2;
    }
  }
  const result = { ...mesh, positions }, a = auditSurface(result);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [j, k, l] = mesh.indices.slice(i, i + 3).map((v) => v * 3);
    const normal = (p) => {
      const x = p[k] - p[j], y = p[k + 1] - p[j + 1], z = p[k + 2] - p[j + 2], u = p[l] - p[j], v = p[l + 1] - p[j + 1], w = p[l + 2] - p[j + 2];
      return [y * w - z * v, z * u - x * w, x * v - y * u];
    };
    const n2 = normal(mesh.positions), m = normal(positions), a2 = Math.hypot(...n2), b = Math.hypot(...m);
    if (b / a2 < 0.2 || n2.reduce((s, v, i2) => s + v * m[i2], 0) / (a2 * b) < 0.15) throw Error("H4 pose face fold");
  }
  if (a.components !== 1 || a.boundary || a.nonManifold || a.orientationErrors || a.degenerate || a.volume <= 0) throw Error("H4 pose invalid");
  return result;
}
function faceMorphTargets(mesh, r, anchors) {
  const targets = {};
  for (const key of Object.keys(POSE_RANGES)) for (const sign of [-1, 1]) {
    const m = poseHead(mesh, { ...r, pose: { [key]: sign } }, anchors);
    targets[key + (sign > 0 ? "_up" : "_down")] = m.positions.map((v, i) => v - mesh.positions[i]);
  }
  return targets;
}

// studio/head.js
var HEAD_PARAMS = Object.freeze({
  height: [0.85, 1.2, 1],
  craniumWidth: [0.8, 1.22, 1],
  craniumDepth: [0.85, 1.2, 1],
  jawWidth: [0.7, 1.3, 1],
  chin: [0.7, 1.3, 1],
  cheek: [0.75, 1.3, 1],
  eyeSpacing: [0.85, 1.15, 1],
  eyeSize: [0.85, 1.15, 1],
  brow: [0.6, 1.4, 1],
  noseLength: [0.75, 1.3, 1],
  noseWidth: [0.7, 1.4, 1],
  noseProjection: [0.7, 1.4, 1],
  mouthWidth: [0.75, 1.25, 1],
  lipVolume: [0.65, 1.4, 1],
  earSize: [0.75, 1.25, 1]
});
var HEAD_LABELS = { height: "\u0412\u044B\u0441\u043E\u0442\u0430 \u0433\u043E\u043B\u043E\u0432\u044B", craniumWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0447\u0435\u0440\u0435\u043F\u0430", craniumDepth: "\u0413\u043B\u0443\u0431\u0438\u043D\u0430 \u0447\u0435\u0440\u0435\u043F\u0430", jawWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0447\u0435\u043B\u044E\u0441\u0442\u0438", chin: "\u041F\u043E\u0434\u0431\u043E\u0440\u043E\u0434\u043E\u043A", cheek: "\u0421\u043A\u0443\u043B\u044B", eyeSpacing: "\u0420\u0430\u0441\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043C\u0435\u0436\u0434\u0443 \u0433\u043B\u0430\u0437\u0430\u043C\u0438", eyeSize: "\u0420\u0430\u0437\u043C\u0435\u0440 \u0433\u043B\u0430\u0437", brow: "\u041D\u0430\u0434\u0431\u0440\u043E\u0432\u043D\u044B\u0435 \u0434\u0443\u0433\u0438", noseLength: "\u0414\u043B\u0438\u043D\u0430 \u043D\u043E\u0441\u0430", noseWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u043D\u043E\u0441\u0430", noseProjection: "\u0412\u044B\u0441\u0442\u0443\u043F \u043D\u043E\u0441\u0430", mouthWidth: "\u0428\u0438\u0440\u0438\u043D\u0430 \u0440\u0442\u0430", lipVolume: "\u041E\u0431\u044A\u0451\u043C \u0433\u0443\u0431", earSize: "\u0420\u0430\u0437\u043C\u0435\u0440 \u0443\u0448\u0435\u0439" };
function createHeadRecipe() {
  return normalizeHeadRecipe({ schema: "astra.studio.head", version: 1, scale: 1, resolution: 112, parameters: Object.fromEntries(Object.entries(HEAD_PARAMS).map(([k, v]) => [k, v[2]])) });
}
function normalizeHeadRecipe(r) {
  if (r?.schema !== "astra.studio.head" || r.version !== 1 || !Number.isFinite(r.scale) || r.scale < 0.6 || r.scale > 1.5 || ![84, 112, 144].includes(r.resolution)) throw Error("Invalid head recipe");
  const parameters = Object.fromEntries(Object.entries(HEAD_PARAMS).map(([k, [lo, hi]]) => {
    const v = r.parameters?.[k];
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Invalid parameter " + k);
    return [k, v];
  }));
  return { schema: r.schema, version: 1, scale: r.scale, resolution: r.resolution, parameters, ...r.face !== void 0 ? { face: normalizeFace(r.face) } : {}, ...r.skull !== void 0 ? { skull: normalizeSkull(r.skull) } : {}, ...r.tissue !== void 0 ? { tissue: normalizeTissue(r.tissue) } : {}, ...r.fit !== void 0 ? { fit: normalizeFit(r.fit) } : {}, ...r.pose !== void 0 ? { pose: normalizePose(r.pose) } : {} };
}
function buildHeadVolumes(input, form = 0) {
  if (!Number.isFinite(form) || form < 0 || form > 1) throw Error("Invalid head form");
  const morph = (a, b) => a + (b - a) * form;
  const r = normalizeHeadRecipe(input), p = r.parameters, S = r.scale, Y = p.height, positive = [], cutters = [], eyes = [], anchors = {};
  if (r.fit?.enabled) return buildFittedHead(r);
  if (r.face?.enabled) return buildCranioface(r, r.face);
  const pos = (a) => [a[0] * S, a[1] * S * Y, a[2] * S], rad = (a) => [a[0] * S, a[1] * S * Y, a[2] * S];
  const ell = (name2, c, v) => ellipsoidVolume(pos(c), rad(v), name2);
  const add3 = (name2, c, v) => positive.push(ell(name2, c, v)), cut = (name2, c, v) => cutters.push(ell(name2, c, v)), anchor = (name2, c) => anchors[name2] = pos(c);
  add3("cranium", [0, 0.142, -0.01], [0.073 * p.craniumWidth, 0.094, 0.084 * p.craniumDepth]);
  add3("midface", [0, morph(0.102, 0.112), morph(0.03, 0.015)], [morph(0.062, 0.06) * p.craniumWidth, morph(0.064, 0.061), morph(0.052, 0.061)]);
  add3("mandible", [0, morph(0.053, 0.057), morph(0.019, 6e-3)], [morph(0.056, 0.05) * p.jawWidth, 0.047, 0.06]);
  add3("chin", [0, morph(0.026, 0.029), morph(0.057, 0.044)], [morph(0.035, 0.032) * p.chin, morph(0.025, 0.022), morph(0.025, 0.021)]);
  add3("neck_attachment", [0, 0.012, -0.015], [0.039, 0.028, 0.039]);
  anchor("neck_attachment", [0, 0, -0.015]);
  anchor("chin", [0, 0.024, morph(0.078, 0.064)]);
  const nx = 0.035 * p.eyeSpacing, ey = 0.139, ez = morph(0.075, 0.061), er = 0.012 * p.eyeSize;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R";
    add3(side + "_cheek", [sign * morph(0.046, 0.039), morph(0.11, 0.114), morph(0.041, 0.023)], [morph(0.027, 0.025) * p.cheek, 0.03, morph(0.037, 0.045)]);
    add3(side + "_brow", [sign * nx, morph(0.16, 0.155), morph(0.057, 0.039)], [morph(0.027, 0.03), morph(0.013, 0.01) * p.brow, morph(0.028, 0.036)]);
    const c = [sign * nx, ey, ez];
    cut(side + "_orbit", [sign * nx, ey, ez + morph(9e-3, 0.013)], [er * morph(1.52, 1.65), er * morph(1.24, 1.15), er * morph(2, 1.8)]);
    if (form > 0) cut(side + "_buccal", [sign * 0.047, 0.079, 0.08], [0.018, 0.02, 0.019 * form]);
    eyes.push({ name: side + "_eye", volume: ell(side + "_eye", c, [er, er, er]) });
    anchor(side + "_eye_center", c);
    add3(side + "_ear", [sign * 0.069 * p.craniumWidth, 0.112, -0.01], [0.013 * p.earSize, 0.032 * p.earSize, 0.021 * p.earSize]);
    cut(side + "_ear_concha", [sign * 0.077 * p.craniumWidth, 0.113, 2e-3], [6e-3 * p.earSize, 0.017 * p.earSize, 0.012 * p.earSize]);
    anchor(side + "_ear", [sign * 0.069 * p.craniumWidth, 0.112, -0.01]);
    add3(side + "_nose_wing", [sign * 0.01 * p.noseWidth, 0.094, morph(0.081, 0.071)], [morph(0.012, 9e-3) * p.noseWidth, morph(0.01, 8e-3), morph(0.012, 0.01)]);
  }
  add3("nose_bridge", [0, morph(0.13, 0.122), morph(0.074, 0.064)], [0.01 * p.noseWidth, 0.029 * p.noseLength, 0.014 * p.noseProjection]);
  add3("nose_tip", [0, 0.099, morph(0.085, 0.074) + 9e-3 * p.noseProjection], [morph(0.013, 0.011) * p.noseWidth, 0.013 * p.noseLength, 0.016 * p.noseProjection]);
  anchor("nose_tip", [0, 0.099, morph(0.085, 0.074) + 0.025 * p.noseProjection]);
  const mw = 0.027 * p.mouthWidth, lv = p.lipVolume;
  add3("upper_lip", [0, 0.067, morph(0.074, 0.06)], [mw, morph(7e-3, 5e-3) * lv, morph(0.011, 9e-3) * lv]);
  add3("lower_lip", [0, 0.054, morph(0.074, 0.06)], [mw * 0.94, morph(8e-3, 6e-3) * lv, morph(0.011, 9e-3) * lv]);
  cut("mouth_groove", [0, 0.061, morph(0.084, 0.069)], [mw * 0.91, 25e-4, 0.01]);
  anchor("mouth_L", [-mw, 0.061, morph(0.077, 0.063)]);
  anchor("mouth_R", [mw, 0.061, morph(0.077, 0.063)]);
  const skin = subtractVolumes(unionVolumes(positive, morph(3e-3, 7e-3) * S, "head_union"), cutters, 8e-4 * S, "head_skin");
  return { recipe: r, skin, eyes, anchors, units: "metres" };
}
function generateHead(input, form = 0) {
  const h = buildHeadVolumes(input, form);
  let mesh = fuseVolumes([h.skin], { resolution: h.recipe.resolution, blend: 0 });
  mesh.name = "head_skin";
  if (h.recipe.fit?.enabled) mesh = poseHead(mesh, h.recipe, h.anchors);
  const eyes = h.eyes.map((e) => {
    const m = fuseVolumes([e.volume], { resolution: 32, blend: 0 });
    m.name = e.name;
    return m;
  });
  const audits = [mesh, ...eyes].map((m) => ({ name: m.name, ...auditSurface(m) }));
  return { segments: [mesh, ...eyes], anchors: h.anchors, recipe: h.recipe, units: "metres", topology: "implicit-head-plus-eyes", rigged: false, audits, ...h.fitReport ? { fitReport: h.fitReport } : {} };
}

// labs/environment-ingest.js
var environment_ingest_exports = {};
__export(environment_ingest_exports, {
  analyzeScene: () => analyzeScene,
  depthPixels: () => depthPixels,
  normalizeRecipe: () => normalizeRecipe2
});

// labs/light-analysis.js
var light_analysis_exports = {};
__export(light_analysis_exports, {
  analyzeImage: () => analyzeImage,
  analyzeLight: () => analyzeLight
});

// labs/safe-image.js
async function decodeSafeImage(url) {
  const u = new URL(url, document.baseURI);
  if (!["http:", "https:", "blob:", "data:"].includes(u.protocol)) throw Error("\u041D\u0435\u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u043C\u044B\u0439 \u0438\u0441\u0442\u043E\u0447\u043D\u0438\u043A \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
  let local = null;
  try {
    if (u.protocol === "http:" || u.protocol === "https:") {
      const response = await fetch(u.href, { mode: "cors", credentials: "omit" });
      if (!response.ok || response.type === "opaque") throw Error("\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E: HTTP " + response.status);
      const data = await response.blob();
      if (data.size > 32 * 1024 * 1024) throw Error("\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0435");
      local = URL.createObjectURL(data);
    }
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0434\u0435\u043A\u043E\u0434\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435"));
      img.src = local || u.href;
    });
    if (!img.naturalWidth || !img.naturalHeight) throw Error("\u041F\u0443\u0441\u0442\u043E\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435");
    return img;
  } finally {
    if (local) URL.revokeObjectURL(local);
  }
}

// labs/light-analysis.js
var clamp7 = (v, a, b) => Math.max(a, Math.min(b, v));
var linear = (v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
var srgb = (v) => v <= 31308e-7 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
var luma = (r, g2, b) => 0.2126 * r + 0.7152 * g2 + 0.0722 * b;
var round = (v) => Math.round(v * 1e3) / 1e3;
function tint(sums, neutral = 0.28) {
  const max = Math.max(...sums);
  if (max < 1e-8) return "#ffffff";
  return "#" + sums.map((v) => Math.round(255 * srgb(clamp7(neutral + (1 - neutral) * v / max, 0, 1))).toString(16).padStart(2, "0")).join("");
}
function analyzeLight(data, w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 4 || h < 4 || data.length !== w * h * 4) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435");
  const samples = [], hist = new Uint32Array(256);
  let total = 0, avg = [0, 0, 0], lower = [0, 0, 0], lowerN = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 192) continue;
    const rgb = [linear(data[i] / 255), linear(data[i + 1] / 255), linear(data[i + 2] / 255)];
    const lum = luma(...rgb);
    hist[Math.min(255, Math.floor(lum * 255))]++;
    total++;
    for (let k = 0; k < 3; k++) avg[k] += rgb[k];
    if (y / h > 0.65) {
      lowerN++;
      for (let k = 0; k < 3; k++) lower[k] += rgb[k];
    }
    if (y / h < 0.82) samples.push({ x: (x + 0.5) / w, y: (y + 0.5) / h, rgb, lum });
  }
  if (total < w * h * 0.4 || samples.length < 16) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u043D\u0435\u043F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u044B\u0445 \u043F\u0438\u043A\u0441\u0435\u043B\u0435\u0439");
  function percentile(p) {
    let count2 = 0;
    for (let i = 0; i < 256; i++) {
      count2 += hist[i];
      if (count2 >= total * p) return i / 255;
    }
    return 1;
  }
  const median = percentile(0.5), high = percentile(0.94), mean = luma(...avg.map((v) => v / total));
  const threshold = Math.max(0.025, median + (high - median) * 0.45);
  let sum = 0, sx = 0, sy = 0, key = [0, 0, 0], left = 0, right = 0;
  for (const p of samples) {
    const weight = Math.max(0, p.lum - threshold) ** 1.35;
    sum += weight;
    sx += weight * p.x;
    sy += weight * p.y;
    if (p.x < 0.5) left += weight;
    else right += weight;
    for (let k = 0; k < 3; k++) key[k] += weight * p.rgb[k];
  }
  const cx = sum > 1e-8 ? sx / sum : 0.5, cy = sum > 1e-8 ? sy / sum : 0.35;
  const directional = clamp7((high - median) * 2.1, 0, 1) * clamp7(Math.abs(left - right) / Math.max(sum, 1e-8), 0, 1);
  let secondary = [0, 0, 0], secondWeight = 0;
  for (const p of samples) {
    if (Math.abs(p.x - cx) < 0.27) continue;
    const max = Math.max(...p.rgb), min = Math.min(...p.rgb);
    const weight = Math.max(0, p.lum - threshold * 0.65) * Math.max(0, max - min);
    secondWeight += weight;
    for (let k = 0; k < 3; k++) secondary[k] += weight * p.rgb[k];
  }
  const contrast = clamp7((high - median) * 2, 0, 1);
  return {
    version: 1,
    key: tint(sum > 1e-8 ? key : avg),
    fill: tint(avg, 0.4),
    ground: tint(lowerN ? lower : avg, 0.48),
    rim: tint(secondWeight > 1e-5 ? secondary : avg, 0.35),
    direction: round(clamp7((cx - 0.5) * 2, -1, 1)),
    height: round(clamp7(1 - cy, 0.15, 0.95)),
    keyPower: round(clamp7(0.7 + 2.6 * Math.sqrt(high), 0.7, 3.3)),
    fillPower: round(clamp7(0.25 + 1.5 * Math.sqrt(mean), 0.25, 1.3)),
    rimPower: round(clamp7(0.35 + 1.3 * contrast, 0.35, 1.65)),
    exposure: round(clamp7(0.84 + 0.3 * Math.sqrt(mean), 0.84, 1.14)),
    confidence: round(clamp7(contrast * 0.55 + directional * 0.45, 0, 1)),
    median: round(median),
    highlight: round(high),
    mean: round(mean)
  };
}
async function analyzeImage(url) {
  const img = await decodeSafeImage(url);
  const c = document.createElement("canvas"), s = Math.min(1, 192 / Math.max(img.naturalWidth, img.naturalHeight));
  c.width = Math.max(4, Math.round(img.naturalWidth * s));
  c.height = Math.max(4, Math.round(img.naturalHeight * s));
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const p = ctx.getImageData(0, 0, c.width, c.height);
  return analyzeLight(p.data, p.width, p.height);
}

// labs/environment-ingest.js
var clamp8 = (x, a, b) => Math.max(a, Math.min(b, x));
var round2 = (x) => Math.round(x * 1e3) / 1e3;
var smooth2 = (x) => {
  x = clamp8(x, 0, 1);
  return x * x * (3 - 2 * x);
};
function analyzeScene(data, w, h, sourceWidth = w, sourceHeight = h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 16 || h < 16 || data.length !== w * h * 4) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0440\u0430\u0441\u0442\u0440");
  const light = analyzeLight(data, w, h), lum = new Float32Array(w * h), rows2 = new Float32Array(h);
  let fingerprint = 2166136261;
  for (let i = 0; i < data.length; i++) fingerprint = Math.imul(fingerprint ^ data[i], 16777619) >>> 0;
  for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255;
  for (let y = 1; y < h - 1; y++) {
    let s = 0, n2 = 0;
    for (let x = Math.floor(w * 0.12); x < w * 0.88; x++) {
      s += Math.abs(lum[(y + 1) * w + x] - lum[(y - 1) * w + x]);
      n2++;
    }
    rows2[y] = s / Math.max(1, n2);
  }
  const from = Math.ceil(h * 0.4), to = Math.floor(h * 0.76);
  let best = from, score = -1, total = 0;
  for (let y = from; y <= to; y++) {
    const q = (rows2[y - 1] + 2 * rows2[y] + rows2[y + 1]) / 4;
    total += q;
    if (q > score) {
      best = y;
      score = q;
    }
  }
  const mean = total / (to - from + 1), confidence = clamp8((score - mean) / Math.max(0.05, score), 0, 1);
  const horizon = round2(confidence > 0.18 ? best / (h - 1) : 0.6);
  const floor = round2(clamp8(horizon + (1 - horizon) * 0.52, 0.68, 0.89));
  const blocks = [];
  for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 10; gx++) {
    const x0 = Math.floor(gx * w / 10), x1 = Math.floor((gx + 1) * w / 10), y0 = Math.floor(gy * h / 6), y1 = Math.floor((gy + 1) * h / 6);
    if ((gy + 0.5) / 6 > horizon) continue;
    let sum = 0, n2 = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      sum += lum[y * w + x];
      n2++;
    }
    blocks.push({ x: round2((gx + 0.5) / 10), y: round2((gy + 0.5) / 6), brightness: round2(sum / Math.max(1, n2)) });
  }
  const highlights = [];
  for (const p of blocks.sort((a, b) => b.brightness - a.brightness)) {
    if (p.brightness < 0.1 || highlights.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.22)) continue;
    highlights.push(p);
    if (highlights.length === 3) break;
  }
  return { version: 1, source: { width: sourceWidth, height: sourceHeight, sampleWidth: w, sampleHeight: h, sampleFingerprint: fingerprint.toString(16).padStart(8, "0") }, method: "row-edge-heuristic", groundStart: horizon, fighterFloor: floor, depthStrength: 0.18, confidence: round2(confidence), light, highlights, confirmed: false };
}
function normalizeRecipe2(recipe2, source) {
  if (recipe2?.version !== 1 || !recipe2.source || !source || ["width", "height", "sampleWidth", "sampleHeight", "sampleFingerprint"].some((k) => recipe2.source[k] !== source[k])) throw Error("\u0420\u0435\u0446\u0435\u043F\u0442 \u043E\u0442\u043D\u043E\u0441\u0438\u0442\u0441\u044F \u043A \u0434\u0440\u0443\u0433\u043E\u043C\u0443 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044E");
  const n2 = (v, a, b) => {
    if (!Number.isFinite(v) || v < a || v > b) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440 \u0440\u0435\u0446\u0435\u043F\u0442\u0430");
    return v;
  };
  const groundStart = n2(recipe2.groundStart, 0.2, 0.85), fighterFloor = n2(recipe2.fighterFloor, 0.42, 0.9), depthStrength = n2(recipe2.depthStrength, 0, 0.4);
  if (fighterFloor <= groundStart + 0.02) throw Error("\u041B\u0438\u043D\u0438\u044F \u043D\u043E\u0433 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u043D\u0438\u0436\u0435 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0437\u0435\u043C\u043B\u0438");
  return { groundStart, fighterFloor, depthStrength, confirmed: recipe2.confirmed === true };
}
function depthPixels(w, h, groundStart) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = Math.round(255 * (0.12 + 0.88 * smooth2((y / (h - 1) - groundStart) / Math.max(0.01, 1 - groundStart))));
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = v;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}

// labs/environment-surfaces.js
var environment_surfaces_exports = {};
__export(environment_surfaces_exports, {
  MAX_REGIONS: () => MAX_REGIONS,
  ellipseFromDrag: () => ellipseFromDrag,
  suggestWater: () => suggestWater,
  validateRegions: () => validateRegions,
  viewportRegions: () => viewportRegions
});
var MAX_REGIONS = 12;
var clamp9 = (v, a, b) => Math.max(a, Math.min(b, v));
var round3 = (v) => Math.round(v * 1e4) / 1e4;
function validateRegions(regions, ground = 0.2) {
  if (!Array.isArray(regions) || regions.length > MAX_REGIONS) throw Error("\u0414\u043E 12 \u0437\u043E\u043D \u0432\u043E\u0434\u044B");
  return regions.map((r) => {
    if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isFinite)) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0437\u043E\u043D\u0430 \u0432\u043E\u0434\u044B");
    const [x, y, rx, ry] = r;
    if (rx < 5e-3 || ry < 5e-3 || x - rx < -1e-8 || x + rx > 1 + 1e-8 || y - ry < ground - 1e-8 || y + ry > 1 + 1e-8) throw Error("\u0417\u043E\u043D\u0430 \u0434\u043E\u043B\u0436\u043D\u0430 \u043D\u0430\u0445\u043E\u0434\u0438\u0442\u044C\u0441\u044F \u0432\u043D\u0443\u0442\u0440\u0438 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F \u043D\u0438\u0436\u0435 \u0433\u0440\u0430\u043D\u0438\u0446\u044B \u0437\u0435\u043C\u043B\u0438");
    return r.map(round3);
  });
}
function ellipseFromDrag(a, b, ground) {
  const x0 = clamp9(Math.min(a.x, b.x), 0, 1), x1 = clamp9(Math.max(a.x, b.x), 0, 1);
  const y0 = clamp9(Math.min(a.y, b.y), ground, 1), y1 = clamp9(Math.max(a.y, b.y), ground, 1);
  return validateRegions([[(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]], ground)[0];
}
function viewportRegions(regions, uv) {
  const [sx, sy, ox, oy] = uv;
  if (![sx, sy, ox, oy].every(Number.isFinite) || sx <= 0 || sy <= 0) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043A\u0430\u0434\u0440");
  return regions.map(([x, y, rx, ry]) => [(x - ox) / sx, (y - oy) / sy, rx / sx, ry / sy]).filter(([x, y, rx, ry]) => x + rx > 0 && x - rx < 1 && y + ry > 0 && y - ry < 1);
}
function suggestWater(data, w, h, ground) {
  const lum = (x, y) => {
    const i = (y * w + x) * 4;
    return (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
  };
  const candidates = [];
  for (let gy = 0; gy < 20; gy++) for (let gx = 0; gx < 12; gx++) {
    const x = (gx + 0.5) / 12, y = (gy + 0.5) / 20, rx = 0.04, ry = 0.022;
    if (y - ry < ground || y + ry > 1 || x - rx < 0 || x + rx > 1) continue;
    const cx = Math.round(x * (w - 1)), cy = Math.round(y * (h - 1)), dx = Math.max(1, Math.round(rx * w)), dy = Math.max(1, Math.round(ry * h));
    let sum = 0, sq = 0, n2 = 0, ring = 0, rn = 0;
    for (let yy = Math.max(0, cy - dy * 2); yy <= Math.min(h - 1, cy + dy * 2); yy++) for (let xx = Math.max(0, cx - dx * 2); xx <= Math.min(w - 1, cx + dx * 2); xx++) {
      const v = lum(xx, yy);
      if (Math.abs(xx - cx) <= dx && Math.abs(yy - cy) <= dy) {
        sum += v;
        sq += v * v;
        n2++;
      } else {
        ring += v;
        rn++;
      }
    }
    if (!n2 || !rn) continue;
    const avg = sum / n2, contrast = avg - ring / rn, noise = Math.sqrt(Math.max(0, sq / n2 - avg * avg));
    const score = contrast - noise * 0.25;
    if (avg > 0.12 && contrast > 0.035 && score > 0.025) candidates.push({ region: [x, y, rx, ry].map(round3), score: round3(score) });
  }
  const out = [];
  for (const a of candidates.sort((a2, b) => b.score - a2.score)) {
    if (out.some((b) => Math.hypot((a.region[0] - b.region[0]) / 0.12, (a.region[1] - b.region[1]) / 0.065) < 1)) continue;
    out.push(a);
    if (out.length === 6) break;
  }
  return out;
}

// labs/environment-layers.js
var environment_layers_exports = {};
__export(environment_layers_exports, {
  contains: () => contains,
  rasterizeLayers: () => rasterizeLayers,
  validateLayers: () => validateLayers
});
var bounded = (n2) => Number.isFinite(n2) && n2 >= 0 && n2 <= 1;
var kinds = ["far", "middle", "near", "ground", "foreground"];
function validateLayers(layers) {
  if (!Array.isArray(layers) || layers.length > 24) throw Error("\u0414\u043E 24 \u0441\u043B\u043E\u0451\u0432");
  return layers.map((l, i) => {
    if (!l || !kinds.includes(l.kind) || !bounded(l.depth) || !Array.isArray(l.points) || l.points.length < 3 || l.points.length > 64) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0441\u043B\u043E\u0439 " + (i + 1));
    const points = l.points.map((p) => {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(bounded)) throw Error("\u0422\u043E\u0447\u043A\u0430 \u0432\u043D\u0435 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F");
      return p.map((n2) => Math.round(n2 * 1e5) / 1e5);
    });
    const area = Math.abs(points.reduce((sum, p, j) => {
      const q = points[(j + 1) % points.length];
      return sum + p[0] * q[1] - q[0] * p[1];
    }, 0)) / 2;
    if (area < 5e-5) throw Error("\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u0430\u043B\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u044C \u0441\u043B\u043E\u044F");
    return { kind: l.kind, depth: l.depth, points };
  });
}
function contains(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = points[i], [c, d] = points[j];
    if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) inside = !inside;
  }
  return inside;
}
function rasterizeLayers(w, h, regions, base) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2 || w * h > 1048576 || base?.length !== w * h * 4) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u043A\u0430\u0440\u0442\u0430");
  const layers = validateLayers(regions), depth = new Uint8ClampedArray(base), labels = new Uint8Array(w * h), masks = layers.map(() => new Uint8Array(w * h));
  layers.forEach((l, i) => {
    const xs = l.points.map((p) => p[0]), ys = l.points.map((p) => p[1]), v = Math.round(l.depth * 255);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) * w)), x1 = Math.min(w, Math.ceil(Math.max(...xs) * w));
    const y0 = Math.max(0, Math.floor(Math.min(...ys) * h)), y1 = Math.min(h, Math.ceil(Math.max(...ys) * h));
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (contains(l.points, (x + 0.5) / w, (y + 0.5) / h)) {
      const k = y * w + x;
      masks[i][k] = 255;
      labels[k] = i + 1;
      depth[k * 4] = depth[k * 4 + 1] = depth[k * 4 + 2] = v;
      depth[k * 4 + 3] = 255;
    }
  });
  return { depth, labels, masks };
}

// labs/scene-materials.js
var scene_materials_exports = {};
__export(scene_materials_exports, {
  createSceneMaterials: () => createSceneMaterials
});

// labs/moisture.js
var unit4 = (v) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
function relax(x, target, rate, dt) {
  return target + (x - target) * Math.exp(-rate * dt);
}
function createMoisture() {
  let absorbed = 0, film = 0, elapsed = 0;
  function reset() {
    absorbed = 0;
    film = 0;
    elapsed = 0;
  }
  function step(seconds, { rain = 0, exposure = 1, wind = 0 } = {}) {
    const dt = Number.isFinite(seconds) ? Math.max(0, Math.min(3600, seconds)) : 0;
    if (dt === 0) return stats();
    const input = unit4(rain) * unit4(exposure), dry = 1 + 0.8 * unit4(wind);
    const aIn = 0.16 * input, aOut = 0.035 * dry * (1 - input);
    const fIn = 0.55 * input, fOut = 0.13 * dry * (1 - input);
    absorbed = unit4(relax(absorbed, aIn / (aIn + aOut), aIn + aOut, dt));
    film = unit4(relax(film, fIn / (fIn + fOut), fIn + fOut, dt));
    elapsed += dt;
    return stats();
  }
  function stats() {
    return { absorbed, film, elapsed };
  }
  return { step, reset, stats };
}

// labs/scene-materials.js
var unit5 = (v) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
var quantize = (v) => Math.round(unit5(v) * 200) / 200;
function createSceneMaterials() {
  const moisture = createMoisture();
  let enabled = true, detail = 0.8, grime = 0.45, exposure = 1;
  function configure(o = {}) {
    enabled = o.enabled === true;
    detail = unit5(o.detail);
    grime = unit5(o.grime);
    exposure = unit5(o.exposure ?? 1);
  }
  function advance(seconds, environment = {}) {
    return moisture.step(seconds, { rain: environment.enabled === true ? unit5(environment.rain) : 0, exposure, wind: Math.abs(environment.wind || 0) });
  }
  function paint(stage, environment = {}) {
    const m = moisture.stats(), rain = environment.enabled === true ? unit5(environment.rain) : 0;
    const absorbed = quantize(m.absorbed), film = quantize(m.film);
    stage.setMaterialOptions({ enabled, wet: absorbed, dirt: 0, strength: 0.8 });
    stage.setMicroDetail({ enabled, strength: detail, grime });
    stage.setWaterFilm({ enabled: enabled && film > 5e-3, amount: film, runoff: film * Math.max(rain, 0.18), time: m.elapsed });
  }
  function stats() {
    return { enabled, detail, grime, exposure, moisture: moisture.stats() };
  }
  return { configure, advance, paint, stats, reset: moisture.reset };
}

// studio/assembly.js
var assembly_exports = {};
__export(assembly_exports, {
  attachExtremities: () => attachExtremities,
  createAssemblyDetails: () => createAssemblyDetails,
  generateAssembly: () => generateAssembly,
  handTransform: () => handTransform,
  normalizeAssemblyDetails: () => normalizeAssemblyDetails
});
var sub6 = (a, b) => a.map((v, i) => v - b[i]);
var unit6 = (a) => a.map((v) => v / Math.hypot(...a));
var cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function createAssemblyDetails() {
  return { head: { ...createHeadRecipe(), resolution: 84 }, hand: { ...createDigitRecipe("hand"), resolution: 84 }, foot: { ...createDigitRecipe("foot"), resolution: 84 } };
}
function normalizeAssemblyDetails(input = {}) {
  const d = createAssemblyDetails(), h = normalizeHeadRecipe(input.head ?? d.head), hand = normalizeDigitRecipe(input.hand ?? d.hand), foot = normalizeDigitRecipe(input.foot ?? d.foot);
  if (hand.kind !== "hand" || foot.kind !== "foot") throw Error("Wrong detailed module kind");
  return { head: { ...h, scale: 1 }, hand: { ...hand, scale: 1, side: "R" }, foot: { ...foot, scale: 1, side: "R" } };
}
function bounds(meshes) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.positions.length; i++) {
    const j = i % 3;
    min[j] = Math.min(min[j], m.positions[i]);
    max[j] = Math.max(max[j], m.positions[i]);
  }
  return { min, max };
}
function mapMesh(mesh, name2, transform) {
  const positions = [];
  for (let i = 0; i < mesh.positions.length; i += 3) positions.push(...transform(mesh.positions.slice(i, i + 3)));
  return { ...mesh, name: name2, positions, indices: mesh.indices.slice(), uv: mesh.uv.slice() };
}
function generateAssembly(recipe2, settings = {}, detailInput = {}) {
  const r = normalizeRecipe(recipe2), s = normalizeSurfaceSettings(settings), d = normalizeAssemblyDetails(detailInput), H = r.anatomy.height, p = r.anatomy;
  const { base, volumes } = buildBodyVolumes(r, { terminalDetails: true }), anchors = { ...base.anchors }, segments = [];
  const core = fuseVolumes(volumes, { resolution: s.resolution, blend: H * s.blend });
  core.name = "body_core";
  segments.push(core);
  return attachExtremities(p, s, d, anchors, segments);
}
function attachExtremities(p, s, d, anchors, segments, options = {}) {
  const H = p.height, attachments = [];
  function attach(name2, model, origin, target2, transform) {
    for (const m of model.segments) segments.push(mapMesh(m, name2 === "head" ? m.name : name2, transform));
    for (const [k, v] of Object.entries(model.anchors)) anchors[name2 + "_" + k] = transform(v);
    const mapped = transform(origin), error = Math.hypot(...sub6(mapped, target2));
    attachments.push({ name: name2, origin: mapped, target: target2.slice(), error });
  }
  const h = options.head ?? generateHead(d.head), o = h.anchors.neck_attachment, target = anchors.neck, scale = (H - target[1]) / (bounds(h.segments).max[1] - o[1]);
  attach("head", h, o, target, (q) => q.map((v, i) => target[i] + (v - o[i]) * scale));
  for (const side of ["L", "R"]) {
    const wrist = anchors[side + "_wrist"], elbow = anchors[side + "_elbow"];
    const h2 = options.hands?.[side] ?? generateAppendage({ ...d.hand, side }, options.claw), o2 = h2.anchors.attachment;
    const scale2 = H * 0.103 * p.hand / (options.handSpan ?? bounds(h2.segments).max[1] - o2[1]);
    attach(side + "_hand", h2, o2, wrist, handTransform(wrist, elbow, scale2, o2));
    const f = options.feet?.[side] ?? generateAppendage({ ...d.foot, side: side === "L" ? "R" : "L" }), fo = f.anchors.attachment, ankle = anchors[side + "_ankle"], b2 = bounds(f.segments);
    const xy = ankle[1] / (fo[1] - b2.min[1]), sz = H * 0.135 * p.foot / (b2.max[2] - b2.min[2]);
    attach(side + "_foot", f, fo, ankle, (q) => [ankle[0] + (q[0] - fo[0]) * sz, ankle[1] + (q[1] - fo[1]) * xy, ankle[2] + (q[2] - fo[2]) * sz]);
  }
  const audits = segments.map((m) => ({ name: m.name, ...auditSurface(m) })), b = bounds(segments);
  return { segments, anchors, attachments, details: d, surfaceSettings: s, audits, bounds: b, units: "metres", topology: "aligned-modular-assembly", rigged: false, welded: false };
}
function handTransform(wrist, elbow, scale, o) {
  const y = unit6(sub6(wrist, elbow)), x = unit6(cross3(y, [0, 0, 1])), z = cross3(x, y);
  return (q) => wrist.map((v, i) => v + scale * (x[i] * (q[0] - o[0]) + y[i] * (q[1] - o[1]) + z[i] * (q[2] - o[2])));
}

// studio/anatomy-solid.js
var anatomy_solid_exports = {};
__export(anatomy_solid_exports, {
  readFusedAnatomy: () => readFusedAnatomy
});
function readFusedAnatomy(data) {
  if (data?.schema !== "astra.a6.result.v1" || !Array.isArray(data.segments) || data.segments.length !== 3) throw Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 A6");
  const names = data.segments.map((m) => m.name);
  if (names.join(",") !== "skin,L_eye,R_eye") throw Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0441\u043E\u0441\u0442\u0430\u0432 A6");
  const r = data.report;
  if (r?.backend !== "manifold3d" || r.components !== 1 || r.boundary !== 0 || r.nonManifold !== 0 || r.orientationErrors !== 0 || !(r.removedInternalVolumeM3 > 0) || r.rigged !== false) throw Error("A6 \u043D\u0435 \u043F\u0440\u043E\u0448\u0451\u043B \u043A\u043E\u043D\u0442\u0440\u043E\u043B\u044C \u0441\u043E\u0435\u0434\u0438\u043D\u0435\u043D\u0438\u044F");
  for (const m of data.segments) {
    if (!Array.isArray(m.positions) || !Array.isArray(m.indices) || !Array.isArray(m.uv) || m.positions.length % 3 || m.indices.length % 3 || m.positions.length < 12 || m.positions.length > 18e5 || m.indices.length < 12 || m.indices.length > 36e5 || m.uv.length !== m.positions.length / 3 * 2 || !m.positions.every(Number.isFinite) || !m.uv.every(Number.isFinite) || !m.indices.every((i) => Number.isInteger(i) && i >= 0 && i < m.positions.length / 3)) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0433\u0435\u043E\u043C\u0435\u0442\u0440\u0438\u044F A6");
  }
  const anchors = data.anchors;
  if (!anchors || typeof anchors !== "object" || Object.values(anchors).some((p) => !Array.isArray(p) || p.length !== 3 || !p.every(Number.isFinite))) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 \u043E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u044B A6");
  const recipe2 = { ...normalizeRecipe(data.recipe), surface: { mode: "assembled", ...normalizeSurfaceSettings(data.recipe.surface) }, details: normalizeAssemblyDetails(data.recipe.details) };
  return { recipe: recipe2, model: { segments: data.segments, anchors, audit: r, report: r, rigged: false, welded: true, topology: "manifold-static-skin", units: "metres" } };
}

// labs/skin-light.js
var skin_light_exports = {};
__export(skin_light_exports, {
  patchSkinChunk: () => patchSkinChunk,
  setSkinScatter: () => setSkinScatter,
  skinDiffuse: () => skinDiffuse
});
var states = /* @__PURE__ */ new WeakMap();
var widths = [0.48, 0.21, 0.08];
var clamp10 = (v) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
function skinDiffuse(mu, strength = 0) {
  mu = Math.max(-1, Math.min(1, mu));
  const a = clamp10(strength);
  return widths.map((w) => (1 - a) * Math.max(0, mu) + a * Math.max(0, mu + w) / ((1 + w) * (1 + w)));
}
function patchSkinChunk(chunk) {
  const line = "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );";
  if (typeof chunk !== "string" || chunk.split(line).length !== 2 || !chunk.includes("void RE_Direct_Physical("))
    throw Error("Unsupported physical shader chunk");
  return "uniform float neoSkinScatter;\n" + chunk.replace(line, `
   float neoMu = clamp(dot(geometryNormal,directLight.direction),-1.0,1.0);
   vec3 neoWidth = vec3(0.48,0.21,0.08);
   vec3 neoWrap = max(vec3(0.0), vec3(neoMu) + neoWidth) / ((1.0+neoWidth)*(1.0+neoWidth));
   vec3 neoDiffuse = mix(vec3(max(0.0,neoMu)),neoWrap,neoSkinScatter);
   reflectedLight.directDiffuse += directLight.color * neoDiffuse * BRDF_Lambert(material.diffuseColor);
 `);
}
function setSkinScatter(material, value, physicalChunk) {
  const amount = clamp10(value);
  let state = states.get(material);
  if (!state) {
    if (amount === 0) return false;
    if (!material.isMeshStandardMaterial) throw Error("Skin requires a standard physical material");
    const patched = patchSkinChunk(physicalChunk), previous = material.onBeforeCompile;
    const previousKey = material.customProgramCacheKey();
    state = { uniform: { value: amount } };
    states.set(material, state);
    material.onBeforeCompile = function(shader, renderer) {
      previous.call(this, shader, renderer);
      const marker = "#include <lights_physical_pars_fragment>";
      if (!shader.fragmentShader.includes(marker)) throw Error("Missing physical shader include");
      shader.uniforms.neoSkinScatter = state.uniform;
      shader.fragmentShader = shader.fragmentShader.replace(marker, patched);
    };
    material.customProgramCacheKey = () => previousKey + "|neo-skin-wrap-v1";
    material.needsUpdate = true;
  }
  state.uniform.value = amount;
  return true;
}

// studio/core/body.js
var body_exports = {};
__export(body_exports, {
  applySculpt: () => applySculpt,
  buildLayers: () => buildLayers,
  createGenerator: () => createGenerator,
  frame: () => frame,
  generate: () => generate,
  handDetails: () => handDetails,
  handSpan: () => handSpan,
  length: () => length,
  mix: () => mix3,
  muscleNames: () => muscleNames,
  mutations: () => mutations,
  normalizeSculpt: () => normalizeSculpt,
  posture: () => posture,
  ranges: () => ranges,
  recipe: () => recipe,
  shift: () => shift,
  sides: () => sides,
  skeleton: () => skeleton,
  stages: () => stages,
  stylized: () => style_exports
});

// studio/core/sculpt.js
var modes = ["draw", "flatten", "pinch", "grab"];
var dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var len2 = (a) => Math.hypot(...a);
var vector = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
function normalizeSculpt(input = []) {
  if (!Array.isArray(input) || input.length > 48) throw Error("\u0414\u043E 48 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0439 \u0441\u043A\u0443\u043B\u044C\u043F\u0442\u0438\u043D\u0433\u0430");
  return input.map((s) => {
    if (!s || !modes.includes(s.mode) || !vector(s.center) || !vector(s.direction) || !Number.isFinite(s.radius) || s.radius < 0.012 || s.radius > 0.14 || !Number.isFinite(s.strength) || Math.abs(s.strength) > 0.18 || s.mirror !== void 0 && typeof s.mirror !== "boolean" || s.center.some((v) => Math.abs(v) > 4) || len2(s.direction) < 0.95 || len2(s.direction) > 1.05 || ["flatten", "pinch"].includes(s.mode) && s.strength < 0 || Object.keys(s).some((k) => !["mode", "center", "direction", "radius", "strength", "mirror"].includes(k)))
      throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u0430\u044F \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u0441\u043A\u0443\u043B\u044C\u043F\u0442\u0438\u043D\u0433\u0430");
    const magnitude = len2(s.direction);
    return {
      mode: s.mode,
      center: s.center.slice(),
      direction: s.direction.map((x) => x / magnitude),
      radius: s.radius,
      strength: s.strength,
      mirror: s.mirror ?? false
    };
  });
}
function fields(s) {
  const a = [s];
  if (s.mirror && Math.abs(s.center[0]) > s.radius * 0.5)
    a.push({ ...s, center: [-s.center[0], s.center[1], s.center[2]], direction: [-s.direction[0], s.direction[1], s.direction[2]], mirror: false });
  return a;
}
function deformPoint(x, y, z, s, out) {
  const c = s.center, n2 = s.direction, r = s.radius;
  const a = x - c[0], b = y - c[1], d = z - c[2], q = 1 - (a * a + b * b + d * d) / (r * r);
  if (q <= 0) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return false;
  }
  const k = s.strength * q * q * q;
  let dx, dy, dz;
  if (s.mode === "draw" || s.mode === "grab") {
    dx = n2[0] * r;
    dy = n2[1] * r;
    dz = n2[2] * r;
  } else {
    const v = a * n2[0] + b * n2[1] + d * n2[2];
    if (s.mode === "flatten") {
      dx = -v * n2[0];
      dy = -v * n2[1];
      dz = -v * n2[2];
    } else {
      dx = -a + v * n2[0];
      dy = -b + v * n2[1];
      dz = -d + v * n2[2];
    }
  }
  out[0] = x + k * dx;
  out[1] = y + k * dy;
  out[2] = z + k * dz;
  return true;
}
function cross4(p, a, b, c) {
  const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
  const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}
function checkFaces(before, after, indices) {
  let minRatio = 1, minCos = 1;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const n2 = cross4(before, a, b, c), m = cross4(after, a, b, c), l = len2(n2), k = len2(m);
    if (l < 1e-14 || k < 1e-14) throw Error("\u0412\u044B\u0440\u043E\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u0433\u0440\u0430\u043D\u044C \u043F\u043E\u0441\u043B\u0435 \u0441\u043A\u0443\u043B\u044C\u043F\u0442\u0438\u043D\u0433\u0430");
    const ratio = k / l, cos = dot4(n2, m) / (l * k);
    minRatio = Math.min(minRatio, ratio);
    minCos = Math.min(minCos, cos);
    if (ratio < 0.24 || ratio > 4 || cos < 0.35) throw Error("\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u0441\u0438\u043B\u044C\u043D\u0430\u044F \u0434\u0435\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F \u0433\u0440\u0430\u043D\u0438; \u0443\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u043A\u0438\u0441\u0442\u044C");
  }
  return { minAreaRatio: minRatio, minNormalCos: minCos };
}
function applySculpt(model, strokes, bones) {
  const ops = normalizeSculpt(strokes);
  if (!ops.length) return model;
  const all = ops.flatMap(fields), out = [0, 0, 0];
  for (const b of bones) {
    let q = b.point.slice();
    for (const s of all) {
      deformPoint(...q, s, out);
      q = out.slice();
    }
    if (Math.hypot(...q.map((v, i) => v - b.point[i])) > 25e-5) throw Error("\u041A\u0438\u0441\u0442\u044C \u0441\u043C\u0435\u0449\u0430\u0435\u0442 \u0441\u0443\u0441\u0442\u0430\u0432 " + b.name + "; \u0443\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0440\u0430\u0434\u0438\u0443\u0441/\u0441\u0438\u043B\u0443");
  }
  const report = { strokes: ops.length, fields: all.length, movedVertices: 0, maxShiftMm: 0, minAreaRatio: 1, minNormalCos: 1, parts: [], topologyPreserved: true, visualApproved: false };
  const segments = model.segments.map((m) => {
    const before = m.positions, p = before.slice();
    let touched = 0, maxShift = 0;
    for (let i = 0; i < p.length; i += 3) {
      let changed2 = false;
      for (const s of all) {
        if (deformPoint(p[i], p[i + 1], p[i + 2], s, out)) {
          p[i] = out[0];
          p[i + 1] = out[1];
          p[i + 2] = out[2];
          changed2 = true;
        }
      }
      if (changed2) {
        const shift2 = Math.hypot(p[i] - before[i], p[i + 1] - before[i + 1], p[i + 2] - before[i + 2]);
        if (shift2 > 1e-9) {
          touched++;
          maxShift = Math.max(maxShift, shift2);
        }
      }
    }
    if (!touched) return m;
    if (m.name.endsWith("_eye")) throw Error("\u0413\u043B\u0430\u0437 \u0437\u0430\u0449\u0438\u0449\u0451\u043D: \u0443\u043C\u0435\u043D\u044C\u0448\u0438\u0442\u0435 \u0440\u0430\u0434\u0438\u0443\u0441 \u043A\u0438\u0441\u0442\u0438");
    if (maxShift > 0.045) throw Error("\u0421\u0443\u043C\u043C\u0430\u0440\u043D\u043E\u0435 \u0441\u043C\u0435\u0449\u0435\u043D\u0438\u0435 \u043F\u0440\u0435\u0432\u044B\u0448\u0430\u0435\u0442 45 \u043C\u043C");
    const quality = checkFaces(before, p, m.indices);
    const a = auditSurface({ ...m, positions: p });
    if (a.components !== 1 || a.boundary || a.nonManifold || a.orientationErrors || a.degenerate || a.volume <= 0)
      throw Error("\u041D\u0430\u0440\u0443\u0448\u0435\u043D\u0430 \u0446\u0435\u043B\u043E\u0441\u0442\u043D\u043E\u0441\u0442\u044C " + m.name);
    const old = model.audits.find((a2) => a2.name === m.name);
    if (!old || Math.abs(a.volume / old.volume - 1) > 0.15) throw Error("\u041E\u0431\u044A\u0451\u043C \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u0431\u043E\u043B\u0435\u0435 \u0447\u0435\u043C \u043D\u0430 15%");
    report.movedVertices += touched;
    report.maxShiftMm = Math.max(report.maxShiftMm, maxShift * 1e3);
    report.minAreaRatio = Math.min(report.minAreaRatio, quality.minAreaRatio);
    report.minNormalCos = Math.min(report.minNormalCos, quality.minNormalCos);
    report.parts.push({ name: m.name, movedVertices: touched, maxShiftMm: maxShift * 1e3, ...quality });
    return { ...m, positions: p };
  });
  if (!report.movedVertices) throw Error("\u041A\u0438\u0441\u0442\u0438 \u043D\u0435 \u0437\u0430\u0442\u0440\u043E\u043D\u0443\u043B\u0438 \u043F\u043E\u0432\u0435\u0440\u0445\u043D\u043E\u0441\u0442\u044C");
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of segments) for (let i = 0; i < m.positions.length; i++) {
    const k = i % 3;
    min[k] = Math.min(min[k], m.positions[i]);
    max[k] = Math.max(max[k], m.positions[i]);
  }
  if (min[1] < -1e-3) throw Error("\u0421\u043A\u0443\u043B\u044C\u043F\u0442\u0443\u0440\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u043A\u0430\u0435\u0442 \u043F\u043E\u043B");
  const changed = new Set(report.parts.map((m) => m.name));
  const audits = segments.map((m) => changed.has(m.name) ? { name: m.name, ...auditSurface(m) } : model.audits.find((a) => a.name === m.name));
  return { ...model, segments, audits, bounds: { min, max }, sculptReport: report };
}

// studio/core/style.js
var style_exports = {};
__export(style_exports, {
  neutralStyle: () => neutralStyle,
  sectionNorm: () => sectionNorm,
  shapedLimb: () => shapedLimb,
  styleFor: () => styleFor,
  styleLabels: () => styleLabels,
  styleRanges: () => styleRanges,
  stylizedFace: () => stylizedFace
});
var styleRanges = { planes: [0, 1, 0], definition: [0, 1, 0], taper: [0, 1, 0], landmarks: [0, 1, 0], faceStyle: [0, 1, 0] };
var styleLabels = { planes: "\u041F\u043B\u043E\u0441\u043A\u043E\u0441\u0442\u0438 \u0444\u043E\u0440\u043C\u044B", definition: "\u0420\u0430\u0437\u0434\u0435\u043B\u0435\u043D\u0438\u0435 \u043C\u044B\u0448\u0446", taper: "\u041A\u043E\u043D\u0442\u0443\u0440 \u043A\u043E\u043D\u0435\u0447\u043D\u043E\u0441\u0442\u0435\u0439", landmarks: "\u041A\u043E\u0441\u0442\u043D\u044B\u0435 \u043E\u0440\u0438\u0435\u043D\u0442\u0438\u0440\u044B", faceStyle: "\u0423\u0433\u043B\u043E\u0432\u0430\u0442\u043E\u0441\u0442\u044C \u043B\u0438\u0446\u0430" };
var mix2 = (a, b, t) => a + (b - a) * t;
var clamp11 = (v, a, b) => Math.max(a, Math.min(b, v));
var neutralStyle = Object.fromEntries(Object.keys(styleRanges).map((k) => [k, 0]));
function styleFor(cfg) {
  return ["anatomy", "mutant"].includes(cfg.stage) ? cfg.style : neutralStyle;
}
function sectionNorm(u, v, t, scale, planes) {
  if (!planes) return Math.sqrt((u * u + v * v) / (scale * scale) + t * t);
  const power = 2 + 1.6 * planes;
  const transverse = (Math.abs(u) ** power + Math.abs(v) ** power) ** (1 / power) / scale;
  return Math.sqrt(transverse * transverse + t * t);
}
function shapedLimb(name2, a, b, r0, r1, amount, depth) {
  const D = b.map((v2, i) => v2 - a[i]), L = Math.hypot(...D), d = D.map((v2) => v2 / L);
  const h = Math.hypot(d[0], d[1]), u = h > 1e-8 ? [d[1] / h, -d[0] / h, 0] : [1, 0, 0];
  const v = [-d[2] * u[1], d[2] * u[0], d[0] * u[1] - d[1] * u[0]];
  const pad = Math.max(r0, r1) * 1.6;
  return { name: name2, min: a.map((x, i) => Math.min(x, b[i]) - pad), max: a.map((x, i) => Math.max(x, b[i]) + pad), distance(x, y, z) {
    x -= a[0];
    y -= a[1];
    z -= a[2];
    const axial = x * d[0] + y * d[1] + z * d[2], t = clamp11(axial / L, 0, 1);
    const radius = mix2(r0, r1, t) * (1 + amount * 0.14 * Math.sin(Math.PI * t) - amount * 0.12 * Math.sin(Math.PI * t) ** 4 * t);
    const shape = amount * Math.sin(Math.PI * t), rx = radius * (1 - 0.12 * shape), rz = radius * (1 + depth * shape);
    const cross6 = Math.hypot((x * u[0] + y * u[1] + z * u[2]) / rx, (x * v[0] + y * v[1] + z * v[2]) / rz, (axial - t * L) / radius);
    return (cross6 - 1) * Math.min(rx, rz, radius);
  } };
}
function stylizedFace(params, style, mutant) {
  const k = style.faceStyle;
  if (!k) return params;
  const target = mutant ? { craniumWidth: 0.9, craniumDepth: 1.04, cheek: 1.19, brow: 1.28, eyeSize: 0.88, noseWidth: 0.82, noseProjection: 0.77, lipVolume: 0.72, mouthWidth: 1.22, chin: 0.85, earSize: 0.88 } : { craniumWidth: 0.96, cheek: 1.12, brow: 1.18, eyeSize: 0.96, noseWidth: 0.94, noseProjection: 1.08, lipVolume: 0.9, mouthWidth: 1.04, chin: 1.08 };
  return { ...params, ...Object.fromEntries(Object.entries(target).map(([key, value]) => [key, mix2(params[key], value, k)])) };
}

// studio/core/frame.js
var stages = ["skeleton", "volume", "anatomy", "mutant"];
var posture = {
  upperArm: [0.48, 0.57, 0.53],
  femur: [0.46, 0.55, 0.49],
  clavicleLift: [-0.018, 0.018, 0],
  thoracicBend: [-0.018, 0.038, 9e-3],
  lean: [-0.045, 0.065, 0],
  kneeForward: [5e-3, 0.046, 0.017],
  elbowFlex: [0, 0.48, 0.16],
  ribWidth: [0.86, 1.14, 1],
  pelvicTilt: [-0.025, 0.025, 0]
};
var muscleNames = [
  "pectoral",
  "deltoid",
  "trapezius",
  "latissimus",
  "rectus",
  "oblique",
  "gluteus",
  "quadriceps",
  "hamstrings",
  "calf",
  "forearm",
  "biceps",
  "triceps",
  "serratus",
  "neck"
];
var muscles = Object.fromEntries(muscleNames.map((k) => [k, [0, 1.35, 1]]));
var bias = Object.fromEntries(muscleNames.map((k) => [k, [-0.27, 0.27, 0]]));
var breadth = Object.fromEntries(muscleNames.map((k) => [k, [0.72, 1.35, 1]]));
var mutations = {
  arms: [0, 0.42, 0.23],
  legs: [0, 0.24, 0.055],
  spine: [0, 0.16, 0.09],
  fingers: [0, 0.25, 0.2],
  claws: [0, 1, 0.75],
  jaw: [0, 0.3, 0.23],
  growths: [0, 1, 0.7],
  hump: [0, 1, 0.73],
  asymmetry: [-0.24, 0.24, 0.12]
};
var ranges = { anatomy: PARAMS, posture, muscles, mutations, bias, breadth, style: styleRanges };
function recipe(input = {}) {
  if (!input || Array.isArray(input) || typeof input !== "object" || input.schema !== void 0 && input.schema !== "neo.anatomy.v1") throw Error("\u041D\u0443\u0436\u0435\u043D \u043F\u0440\u043E\u0435\u043A\u0442 neo.anatomy.v1");
  for (const key of Object.keys(input)) if (!["schema", "stage", "resolution", "sculpt", "face", "fit", ...Object.keys(ranges)].includes(key)) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u043F\u0430\u0440\u0430\u043C\u0435\u0442\u0440 " + key);
  const out = { schema: "neo.anatomy.v1", stage: input.stage ?? "anatomy", resolution: input.resolution ?? 116 };
  if (!stages.includes(out.stage) || ![88, 116, 156, 196].includes(out.resolution)) throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u044D\u0442\u0430\u043F \u0438\u043B\u0438 \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u0438\u0435");
  for (const [group, fields2] of Object.entries(ranges)) {
    const row = Object.hasOwn(input, group) ? input[group] : {};
    if (!row || Array.isArray(row) || typeof row !== "object") throw Error(group);
    for (const k of Object.keys(row)) if (!Object.hasOwn(fields2, k)) throw Error(group + "." + k);
    out[group] = {};
    for (const [k, [lo, hi, def]] of Object.entries(fields2)) {
      const v = Object.hasOwn(row, k) ? row[k] : def;
      if (!Number.isFinite(v) || v < lo || v > hi) throw Error(group + "." + k + " \u0432\u043D\u0435 \u0434\u0438\u0430\u043F\u0430\u0437\u043E\u043D\u0430");
      out[group][k] = v;
    }
  }
  out.anatomy = normalizeRecipe({ ...createRecipe(), anatomy: out.anatomy }).anatomy;
  if (input.sculpt !== void 0) out.sculpt = normalizeSculpt(input.sculpt);
  if (input.face !== void 0) out.face = normalizeFace(input.face);
  if (input.fit !== void 0) out.fit = normalizeFit(input.fit);
  return out;
}
var mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
var shift = (a, x = 0, y = 0, z = 0) => [a[0] + x, a[1] + y, a[2] + z];
var sides = [["L", -1], ["R", 1]];
var length = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
function handDetails(m, side = "R") {
  const r = createDigitRecipe("hand", side);
  r.resolution = 84;
  r.parameters.digitLength = 1 + m.fingers;
  r.parameters.curl = 0.1 + 0.34 * m.claws;
  return r;
}
var handSpan = 0.167;
function frame(input) {
  const cfg = recipe(input), p = cfg.anatomy, s = cfg.posture, H = p.height;
  const m = cfg.stage === "mutant" ? cfg.mutations : Object.fromEntries(Object.keys(mutations).map((k) => [k, 0]));
  const anchors = {}, bones = [], guides = [];
  function joint(name2, parent, q) {
    if (anchors[name2] || parent && !anchors[parent] || !q.every(Number.isFinite)) throw Error("Invalid joint " + name2);
    anchors[name2] = q;
    bones.push({ name: name2, parent, point: q });
    return q;
  }
  const leg = H * p.legRatio * (1 + m.legs), ankle = H * 0.045 * p.foot;
  const torso = H * (1 - p.headRatio - p.legRatio), bend = m.spine + s.lean;
  const pelvis = joint("pelvis", null, [0, leg, -H * (7e-3 + s.pelvicTilt)]);
  const spine = (t, z) => [0, leg + torso * t - H * m.spine * t * t * 0.39, pelvis[2] + H * (z + bend * t * t)];
  joint("waist", "pelvis", spine(0.29, 0.012 + s.pelvicTilt * 0.55));
  const chest = joint("chest", "waist", spine(0.62, -s.thoracicBend));
  const cervical = joint("cervical", "chest", spine(0.87, -s.thoracicBend * 0.4));
  const neck = joint("neck", "cervical", spine(1, 0.011));
  joint("head", "neck", shift(neck, 0, H * p.headRatio * 0.37, 9e-3 * H));
  joint("jaw", "head", shift(neck, 0, 0.03 * H, 0.033 * H));
  const sternum = shift(mix3(chest, cervical, 0.7), 0, -6e-3 * H, H * p.chestDepth * 0.41);
  anchors.sternum = sternum;
  for (const [side, sign] of sides) {
    const tag = side + "_", bias2 = sign * m.asymmetry;
    const hip = joint(tag + "hip", "pelvis", shift(pelvis, sign * H * p.pelvis * 0.294, 0, H * 7e-3));
    const footX = sign * H * p.stance * 0.5;
    const knee = joint(tag + "knee", tag + "hip", [(hip[0] + footX) * 0.5, leg - (leg - ankle) * s.femur, H * s.kneeForward]);
    const an = joint(tag + "ankle", tag + "knee", [footX, ankle, 0]);
    joint(tag + "ball", tag + "ankle", shift(an, 0, -0.026 * H * p.foot, 0.087 * H * p.foot));
    const clavicle = joint(tag + "clavicle", "cervical", shift(sternum, sign * 0.011 * H, 0.011 * H, 0));
    const sh = joint(tag + "shoulder", tag + "clavicle", shift(
      cervical,
      sign * p.shoulder * 0.413 * H,
      H * (s.clavicleLift - 0.012 + bias2 * 0.104),
      H * (7e-3 + m.spine * 0.15)
    ));
    anchors[tag + "scapula"] = shift(mix3(chest, sh, 0.54), 0, -0.011 * H, -p.chestDepth * H * 0.386);
    const arm = H * p.armRatio * (1 + m.arms + bias2 * 0.56), u = arm * s.upperArm, l = arm - u;
    const spread = p.armSpread, down = Math.sqrt(1 - spread ** 2);
    const elbow = joint(tag + "elbow", tag + "shoulder", shift(sh, sign * u * spread, -u * down * Math.cos(0.09), -u * down * Math.sin(0.09)));
    const wrist = joint(tag + "wrist", tag + "elbow", shift(elbow, sign * l * spread, -l * down * Math.cos(s.elbowFlex), l * down * Math.sin(s.elbowFlex)));
    joint(tag + "palm", tag + "wrist", mix3(elbow, wrist, 1 + 0.044 * H * p.hand / l));
    const hand = buildAppendageVolumes(handDetails(m, side));
    const project = handTransform(wrist, elbow, H * 0.103 * p.hand / handSpan, hand.anchors.attachment);
    for (const { name: name2, points } of hand.digits) {
      let parent = tag + "palm";
      for (const [i, q] of points.entries()) {
        const key = tag + name2 + "_" + i;
        joint(key, parent, project(q));
        parent = key;
      }
    }
    guides.push({
      side,
      arm,
      upper: length(sh, elbow),
      lower: length(elbow, wrist),
      thigh: length(hip, knee),
      shin: length(knee, an),
      collar: length(clavicle, sh)
    });
  }
  return { cfg, p, m, H, anchors, bones, guides, joint };
}
function skeleton(f) {
  const { anchors: a, H, p } = f, segments = [];
  const shaft = (name2, start, end, r, shape = [[0, 1.3], [0.08, 1.45], [0.24, 0.93], [0.68, 0.78], [0.91, 1.31], [1, 1.15]]) => {
    segments.push(sweep(name2, start, end, shape.map(([t, x, z = x]) => [t, r * x, r * z]), 12));
  };
  const arc = (name2, pts, r) => pts.slice(1).forEach((b, i) => shaft(name2 + i, mix3(pts[i], b, -0.045), mix3(pts[i], b, 1.045), r, [[0, 1], [1, 0.93]]));
  const points = [a.pelvis, a.waist, a.chest, a.cervical, a.neck];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
    const c = mix3(points[i], points[i + 1], j / 5), d = mix3(points[i], points[i + 1], (j + 0.94) / 5);
    shaft("spine_" + i + "_" + j, shift(c, 0, 0, -0.023 * H), shift(d, 0, 0, -0.023 * H), H * (0.016 - 1e-3 * i), [[0, 1], [0.5, 0.87], [1, 1]]);
  }
  shaft("sternum", shift(a.sternum, 0, -0.105 * H, 0), a.sternum, H * 0.012);
  shaft("mandible", shift(a.neck, 0, 0.011 * H, 0.018 * H), a.jaw, 0.017 * H, [[0, 0.54, 0.42], [0.34, 1, 0.58], [0.9, 1, 0.53], [1, 0.55, 0.3]]);
  shaft("occipital", shift(a.neck, 0, -0.013 * H, -0.023 * H), a.head, 0.012 * H);
  shaft("skull", a.neck, shift(a.neck, 0, H * p.headRatio, 0), H * p.headRatio, [[0, 0.13, 0.14], [0.2, 0.23, 0.26], [0.43, 0.29, 0.35], [0.68, 0.34, 0.39], [0.86, 0.28, 0.31], [1, 0.06, 0.08]]);
  for (const [side, sign] of sides) {
    const k = side + "_", at = (q, x, y, z) => shift(q, H * x * sign, H * y, H * z);
    const hp = a[k + "hip"], kn = a[k + "knee"], an = a[k + "ankle"], sh = a[k + "shoulder"], el = a[k + "elbow"], wr = a[k + "wrist"];
    shaft(k + "ilium", hp, at(hp, p.pelvis * 0.074, 0.072, -0.02), H * p.pelvis * 0.205, [[0, 0.4, 0.5], [0.45, 0.59, 0.9], [0.85, 0.94, 1.2], [1, 0.57, 0.85]]);
    arc(k + "pelvic_ring", [hp, at(a.pelvis, 0.028, -0.033, 0.016), at(a.pelvis, 0, -0.015, 0.034), at(hp, 0, 0, 0.01)], H * 9e-3);
    shaft(k + "sacrum", a.pelvis, at(hp, 0, 0.03, -0.016), H * 0.019);
    for (let i = 0; i < 10; i++) {
      const u = i / 9, c = mix3(a.cervical, a.waist, 0.09 + 0.73 * u), width = p.shoulder * (0.222 + 0.135 * Math.sin(u * 2.9)) * f.cfg.posture.ribWidth;
      const path = Array.from({ length: 10 }, (_, j) => {
        const t = Math.PI * j / 9 * (i > 7 ? 0.69 : 0.96);
        return at(c, 8e-3 + width * Math.sin(t), -0.019 * j / 9, -p.chestDepth * 0.404 * Math.cos(t));
      });
      path[0] = shift(c, 0, 0, -0.023 * H);
      if (i < 7) path.push(at(a.sternum, 0, -0.015 * i, 0));
      arc(k + "rib" + i + "_", path, 32e-4 * H);
    }
    arc(k + "clavicle", [a[k + "clavicle"], at(mix3(a[k + "clavicle"], sh, 0.6), 0, 7e-3, 4e-3), sh], 6e-3 * H);
    const blade = a[k + "scapula"];
    shaft(k + "scapula", at(blade, -0.01, -0.046, 0), at(blade, 7e-3, 0.026, 0), H * 0.032, [[0, 0.12, 0.08], [0.68, 0.92, 0.16], [1, 0.82, 0.16]]);
    shaft(k + "acromion", blade, sh, 7e-3 * H);
    shaft(k + "socket", at(sh, 0, -0.015, 0), at(sh, 0, 0.014, 0), 0.014 * H, [[0, 0.28], [0.28, 0.92], [0.54, 1], [0.8, 0.81], [1, 0.22]]);
    shaft(k + "humerus", sh, el, 0.0105 * H);
    for (const n2 of [-1, 1]) {
      shaft(k + (n2 > 0 ? "radius" : "ulna"), at(el, n2 * 9e-3, 0, 0), at(wr, n2 * 0.01, 0, 0), H * 6e-3);
      shaft(k + (n2 > 0 ? "fibula" : "tibia"), at(kn, n2 * 9e-3, 0, 0), at(an, n2 * 9e-3, 0, 0), H * (n2 > 0 ? 6e-3 : 0.012));
    }
    const tro = at(hp, 0.016, -0.025, -6e-3);
    shaft(k + "femoral_neck", hp, tro, 0.013 * H);
    shaft(k + "femur", tro, kn, H * 0.015);
    shaft(k + "patella", at(kn, 0, -0.014, 0.016), at(kn, 0, 0.011, 0.017), H * 0.013, [[0, 0.28, 0.25], [0.5, 1, 0.53], [0.85, 0.89, 0.41], [1, 0.32, 0.28]]);
    shaft(k + "ankle_joint", at(an, 0, -0.031 * p.foot, 0), an, 0.012 * H * p.foot);
    const ball = a[k + "ball"];
    shaft(k + "heel", at(an, 0, -0.03 * p.foot, -0.016 * p.foot), ball, 0.0102 * H * p.foot);
    shaft(k + "carpal", at(wr, -0.012, 0, 0), at(wr, 0.012, 0, 0), 8e-3 * H);
    for (const name2 of ["thumb", "index", "middle", "ring", "little"]) {
      let start = wr;
      for (let j = 0; j < (name2 === "thumb" ? 3 : 4); j++) {
        const end = a[k + name2 + "_" + j];
        shaft(k + name2 + j, start, end, H * (38e-4 - j * 52e-5));
        start = end;
      }
    }
    for (let i = -2; i <= 2; i++) {
      shaft(k + "metatarsal" + i, an, at(ball, i * 0.01 * p.foot, -0.011 * p.foot, 0.03 * p.foot), H * 4e-3 * p.foot);
    }
  }
  return segments;
}

// studio/core/balance.js
var cross5 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function chain(points) {
  const q = [];
  for (const p of points) {
    while (q.length > 1 && cross5(q.at(-2), q.at(-1), p) <= 0) q.pop();
    q.push(p);
  }
  return q.slice(0, -1);
}
function balance(segments) {
  const points = [], moment = [0, 0, 0];
  let volume6 = 0;
  for (const { positions: p, indices: t, name: name2 } of segments) {
    if (name2.endsWith("_eye")) continue;
    if (name2.endsWith("_foot")) {
      for (let i = 0; i < p.length; i += 3) if (p[i + 1] < 5e-3) points.push([p[i], p[i + 2]]);
    }
    for (let i = 0; i < t.length; i += 3) {
      const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3;
      const w = p[a] * (p[b + 1] * p[c + 2] - p[c + 1] * p[b + 2]) + p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
      volume6 += w;
      for (let j = 0; j < 3; j++) moment[j] += w * (p[a + j] + p[b + j] + p[c + j]);
    }
  }
  const center = moment.map((v) => v / (4 * volume6)), ground = [center[0], center[2]];
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const hull = chain(points).concat(chain(points.reverse()));
  if (hull.length < 3 || !center.every(Number.isFinite)) throw Error("\u041D\u0435\u0434\u043E\u0441\u0442\u0430\u0442\u043E\u0447\u043D\u043E \u0434\u0430\u043D\u043D\u044B\u0445 \u043E\u043F\u043E\u0440\u044B");
  const margin = Math.min(...hull.map((a, i) => {
    const b = hull[(i + 1) % hull.length];
    return cross5(a, b, ground) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  }));
  return { center, hull, margin };
}

// studio/core/body.js
function belly(name2, a, b, r, s, bias2, planes = 0) {
  const c = mix3(a, b, 0.5), len3 = length(a, b), D = b.map((x, i) => (x - a[i]) / len3);
  const h = Math.hypot(D[0], D[1]);
  const U = h > 1e-6 ? [D[1] / h, -D[0] / h, 0] : [1, 0, 0];
  const V = [-D[2] * U[1], D[2] * U[0], D[0] * U[1] - D[1] * U[0]];
  const k = Math.min(r, s), half = len3 * 0.5 + k * 0.24, pad = Math.max(r, s) * 1.6;
  return {
    name: name2,
    min: a.map((x, i) => Math.min(x, b[i]) - pad),
    max: a.map((x, i) => Math.max(x, b[i]) + pad),
    distance(x, y, z) {
      x -= c[0];
      y -= c[1];
      z -= c[2];
      const u = (x * U[0] + y * U[1]) / r, v = (x * V[0] + y * V[1] + z * V[2]) / s, t = (x * D[0] + y * D[1] + z * D[2]) / half;
      const scale = 1 + bias2 * Math.max(-1, Math.min(1, t));
      return k * (sectionNorm(u, v, t, scale, planes) - 1);
    }
  };
}
function buildLayers(f) {
  const { p, H, cfg, m, anchors: a } = f, base = [], muscles2 = [], anatomy = [];
  const style = styleFor(cfg), def = style.definition, land = style.landmarks;
  const oval = (n2, c, x, y, z) => base.push(ellipsoidVolume(c, [x * H, y * H, z * H], n2));
  const beam = (n2, a2, b, x, y) => base.push(taperedCapsule(a2, b, x * H, y * H, n2));
  const bulk = Math.sqrt(p.mass), rib = p.shoulder * 0.373 * cfg.posture.ribWidth * bulk;
  const depth = p.chestDepth * 0.5 * bulk, hip = p.pelvis * 0.48 * bulk, waist = p.waist * 0.49 * bulk;
  const { pelvis: P, waist: W, chest: C, cervical: T, neck: N } = a;
  const core = 1 - 0.12 * def;
  const limbCore = (n2, a2, b, x, y, z) => base.push(style.taper ? shapedLimb(n2, a2, b, x * H, y * H, style.taper, z) : taperedCapsule(a2, b, x * H, y * H, n2));
  const offset = (q, y, z) => shift(q, 0, y * H, z * H);
  base.push(belly("pelvic_bowl", offset(P, -0.045, 0), mix3(P, W, 0.69), hip * H, 0.058 * bulk * H, 0.12, style.planes * 0.65));
  base.push(belly("abdomen", P, C, waist * H, 0.051 * bulk * H * core, -0.04, style.planes * 0.35));
  base.push(belly("thorax", mix3(W, C, 0.08), mix3(T, N, 0.38), rib * H * core, H * depth * core, 0.1, style.planes * 0.6));
  beam("cervical", T, offset(N, 0.021, 2e-3), 0.034 * p.neck, 0.026 * p.neck);
  if (m.hump) oval("hump", offset(mix3(C, T, 0.68), 0, -0.045 * m.hump), 0.058, 0.083, depth + 0.015 * m.hump);
  if (m.growths) for (let i = 0; i < 5; i++) {
    const q = mix3(C, T, i * 0.22), g2 = m.growths * (1 - i * 0.11);
    beam("dorsal_" + i, offset(q, 0, -depth * 0.55), offset(q, 0.048 * g2, -depth - 0.044 * m.hump - 0.055 * g2), 0.011, 3e-3);
  }
  for (const [side, sign] of sides) {
    let add3 = function(group, origin, insertion, x, z, bias2 = 0, local = bulk) {
      const size = cfg.muscles[group] * local;
      if (!size) return;
      const width = cfg.breadth[group];
      bias2 += cfg.bias[group];
      const radii = [H * x * size * width, H * z * size / width], name2 = tag + group + "_" + muscles2.length;
      const shape = belly(name2, origin, insertion, ...radii, bias2, style.planes);
      shape.blend = Math.min(7e-3 * H * (1 - 0.42 * def), ...radii);
      shape.group = group;
      muscles2.push({ name: name2, side, group, origin, insertion, radii, bias: bias2 });
      anatomy.push(shape);
    };
    const tag = side + "_", at = (q, x = 0, y = 0, z = 0) => shift(q, x * H * sign, y * H, z * H);
    const sh = a[tag + "shoulder"], el = a[tag + "elbow"], wr = a[tag + "wrist"];
    const hp = a[tag + "hip"], kn = a[tag + "knee"], an = a[tag + "ankle"];
    const arm = p.armBulk * (1 + m.asymmetry * sign), leg = p.legBulk;
    const limb = (u, v, k) => (t, x = 0, z = 0) => at(mix3(u, v, t), x * k, 0, z * k);
    const upper = limb(sh, el, arm), fore = limb(el, wr, arm), thigh = limb(hp, kn, leg), shin = limb(kn, an, leg);
    beam(tag + "collar", mix3(C, T, 0.69), sh, 0.045 * bulk, 0.029 * arm);
    limbCore(tag + "upper", sh, el, 0.027 * arm * core, 0.019 * arm, 0.22);
    limbCore(tag + "lower", el, wr, 0.023 * arm * core, 0.014 * arm, 0.12);
    oval(tag + "olecranon", fore(0, 0, -8e-3), 0.021 * arm, 0.022 * arm, 0.018 * arm);
    oval(tag + "wrist", wr, 0.017 * p.hand * (1 - 0.24 * land), 0.015 * p.hand * (1 - 0.25 * land), 0.013 * p.hand);
    limbCore(tag + "thigh", hp, kn, 0.041 * leg * core, 0.026 * leg, 0.18);
    limbCore(tag + "shin", kn, an, 0.025 * leg * core, 0.016 * leg, 0.2);
    oval(tag + "patella", shin(0.01, 0, 0.022), 0.018 * leg, 0.021 * leg, 0.012 * leg);
    oval(tag + "malleolus", an, 0.021 * p.foot * (1 - 0.14 * land), 0.021 * p.foot * (1 - 0.14 * land), 0.018 * p.foot);
    if (land) {
      const ridge = (n2, u, v, x, z) => {
        const s = belly(tag + n2, u, v, x * H, z * H, 0, style.planes * 0.4);
        s.blend = 5e-3 * H;
        base.push(s);
      };
      ridge("clavicle_relief", at(a[tag + "clavicle"], 4e-3, 0, 2e-3), at(sh, -0.012, -3e-3, 0.018), 7e-3 * land, 8e-3 * land);
      ridge("tibia_relief", shin(0.09, 0, 0.022), shin(0.83, 0, 0.014), 7e-3 * leg * land, 7e-3 * leg * land);
      ridge("forearm_relief", fore(0.15, 0.012, 0.014), fore(0.83, 6e-3, 0.01), 6e-3 * arm * land, 6e-3 * arm * land);
    }
    if (cfg.stage === "volume") continue;
    const blade = a[tag + "scapula"];
    add3("trapezius", at(N, 9e-3, 6e-3, -0.02), at(sh, -6e-3, 2e-3, -9e-3), 0.018, 0.02, -0.2);
    add3("trapezius", at(blade, -2e-3, 0.027, 0.014), at(mix3(W, C, 0.43), 9e-3, 0, -depth * 0.65), 0.027, 0.018, -0.22);
    add3("neck", at(N, 0.018, 0.02, 0), at(a.sternum, 9e-3, 8e-3, -9e-3), 9e-3, 9e-3, 0, p.neck);
    add3("latissimus", at(sh, -0.014, -0.029, -0.021), at(W, 0.025, -0.03, -0.028), 0.032, 0.023, -0.34);
    const stern = at(C, 6e-3, 3e-3, depth * 1.03);
    add3("pectoral", stern, at(sh, -8e-3, -0.022, 0.032), 0.041, 0.026, -0.32);
    add3("pectoral", at(a.sternum, 7e-3, 3e-3, 8e-3), at(sh, -0.01, -0.011, 0.027), 0.018, 0.015, -0.26);
    for (let i = 0; i < 4; i++) {
      const q = mix3(C, P, 0.169 + 0.17 * i), z = depth * (0.83 - i * 0.23) + 0.052 * bulk * (0.175 + i * 0.23);
      add3("rectus", at(q, 0.015, 0.017, z), at(q, 0.014, -0.017, z), 0.014, 0.0105, 0);
    }
    add3("oblique", at(C, rib * 0.78, -0.014, depth * 0.29), at(P, hip * 0.53, 0.041, 0.039), 0.019, 0.023, 0.12);
    for (let i = 0; i < 3; i++) add3("serratus", at(C, rib * 0.92, 0.031 - i * 0.018, 0.015), at(C, rib * 0.57, -9e-3 - i * 0.018, depth * 0.85), 9e-3, 9e-3);
    add3("deltoid", at(sh, -0.013, 0.026, -2e-3), upper(0.34, 0.023), 0.031, 0.037, -0.26, arm);
    add3("biceps", upper(0.11, 0, 0.011), upper(0.93, -3e-3, 0.018), 0.021, 0.022, 0.16, arm);
    add3("triceps", upper(0.03, -4e-3, -0.014), upper(0.94, 0, -0.016), 0.025, 0.022, -0.14, arm);
    add3("forearm", upper(0.87, 0.014, 3e-3), fore(0.83, 9e-3, 4e-3), 0.015, 0.022, -0.36, arm);
    add3("forearm", fore(0.02, -0.012, 3e-3), fore(0.8, -6e-3, 9e-3), 0.015, 0.02, -0.32, arm);
    add3("gluteus", at(P, hip * 0.42, 0.056, -0.031), thigh(0.23, 2e-3, -0.031), 0.041, 0.034, 0.11, leg);
    add3("quadriceps", thigh(0.03, 0, 0.024), thigh(0.95, 0, 0.025), 0.024, 0.028, -0.12, leg);
    add3("quadriceps", thigh(0.09, 0.024, 2e-3), thigh(0.92, 0.018, 0.014), 0.025, 0.031, -0.12, leg);
    add3("quadriceps", thigh(0.39, -0.017, 0.015), thigh(0.99, -0.021, 0.015), 0.019, 0.024, 0.28, leg);
    add3("hamstrings", thigh(0.08, 0, -0.024), thigh(0.97, 8e-3, -0.017), 0.033, 0.022, -0.1, leg);
    add3("calf", shin(0.055, -8e-3, -0.014), shin(0.73, -6e-3, -0.017), 0.022, 0.027, -0.34, leg);
    add3("calf", shin(0.05, 0.011, -0.011), shin(0.62, 8e-3, -0.016), 0.02, 0.024, -0.22, leg);
    add3("calf", shin(0.08, 0.013, 8e-3), shin(0.89, 8e-3, 0.01), 0.016, 0.016, -0.32, leg);
  }
  return { volumes: [...base, ...anatomy], muscles: muscles2, anatomy };
}
function createGenerator() {
  const cache = /* @__PURE__ */ new Map();
  function use(id, key, build) {
    if (cache.get(id)?.key !== key) cache.set(id, { key, value: build() });
    return cache.get(id).value;
  }
  return function generate2(input) {
    const f = frame(input), { cfg, anchors, bones, guides, p, H, m } = f;
    const meta = { recipe: cfg, bones, guides, anchors, units: "metres" };
    if (cfg.stage === "skeleton") return { ...meta, segments: skeleton(f), muscles: [], warnings: [] };
    const { volumes, muscles: muscles2 } = buildLayers(f);
    const style = styleFor(cfg);
    const body = fuseLocalVolumes(volumes, { resolution: cfg.resolution, blend: H * 0.015 * (1 - 0.24 * style.definition) });
    body.name = "body_core";
    const d = createAssemblyDetails(), height = anchors.neck[1] + H * p.headRatio;
    d.head.parameters.jawWidth = d.head.parameters.chin = 1 + m.jaw;
    d.head.parameters = stylizedFace(d.head.parameters, style, cfg.stage === "mutant");
    if (cfg.face?.enabled && ["anatomy", "mutant"].includes(cfg.stage)) d.head.face = cfg.face;
    if (cfg.fit?.enabled && ["anatomy", "mutant"].includes(cfg.stage)) d.head.fit = cfg.fit;
    d.hand = handDetails(m);
    const options = {
      handSpan,
      claw: m.claws,
      hands: {},
      feet: {},
      head: use("head", JSON.stringify([d.head.parameters, style.faceStyle, d.head.face, d.head.fit]), () => generateHead(d.head, style.faceStyle))
    };
    for (const [side] of sides) {
      options.hands[side] = use(side + "h", [m.claws, m.fingers].join(), () => generateAppendage({ ...d.hand, side }, m.claws));
      options.feet[side] = use(side + "f", 0, () => generateAppendage({ ...d.foot, side: side === "L" ? "R" : "L" }));
    }
    let model = attachExtremities({ ...p, height, hand: p.hand * H / height, foot: p.foot * H / height }, { resolution: cfg.resolution }, d, anchors, [body], options);
    if (cfg.stage === "anatomy" || cfg.stage === "mutant") model = applySculpt(model, cfg.sculpt ?? [], bones);
    const support = balance(model.segments), warnings = [];
    for (const v of model.audits) if (v.components !== 1 || v.boundary || v.degenerate || v.orientationErrors || v.nonManifold || v.volume <= 0) warnings.push("\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043F\u043E\u0432\u0435\u0440\u0445\u043D\u043E\u0441\u0442\u044C " + v.name);
    if (p.pelvis * 0.588 < 0.084 * p.legBulk) warnings.push("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0432\u043D\u0443\u0442\u0440\u0435\u043D\u043D\u0438\u0439 \u043A\u043E\u043D\u0442\u0443\u0440 \u0431\u0451\u0434\u0435\u0440");
    if (support.margin < 0) warnings.push("\u041F\u0440\u043E\u0435\u043A\u0446\u0438\u044F \u0446\u0435\u043D\u0442\u0440\u0430 \u0432\u043D\u0435 \u043F\u043B\u043E\u0449\u0430\u0434\u0438 \u043E\u043F\u043E\u0440\u044B");
    if (model.bounds.min[1] < -1e-3) warnings.push("\u041F\u0435\u0440\u0435\u0441\u0435\u0447\u0435\u043D\u0438\u0435 \u043F\u043E\u043B\u0430");
    for (const [side] of sides) {
      const k = side + "_";
      const hand = anchors[k + "index_3"];
      if (Math.abs(hand[0]) < H * (p.pelvis * 0.294 + 0.069 * p.legBulk) && Math.abs(hand[2]) < 0.063 * H)
        warnings.push("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0437\u0430\u0437\u043E\u0440 \u043F\u0430\u043B\u044C\u0446\u0435\u0432 \u0438 \u0431\u0435\u0434\u0440\u0430 " + side);
      if (Math.abs(anchors[k + "elbow"][0]) < H * (p.waist * 0.5 + 0.026 * p.armBulk)) warnings.push("\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u0437\u0430\u0437\u043E\u0440 \u0440\u0443\u043A\u0438 \u0438 \u0442\u0430\u043B\u0438\u0438 " + side);
    }
    return { ...meta, ...model, muscles: muscles2, support, warnings };
  };
}
var generate = createGenerator();

// studio/animation-notifies.mjs
var animation_notifies_exports = {};
__export(animation_notifies_exports, {
  crossingNotifies: () => crossingNotifies,
  normalizeNotifies: () => normalizeNotifies,
  normalizeNotifySheet: () => normalizeNotifySheet,
  notifyKinds: () => notifyKinds,
  notifySchema: () => notifySchema
});
var notifyKinds = Object.freeze({ footstep: "\u0428\u0430\u0433", sound: "\u0417\u0432\u0443\u043A", vfx: "\u042D\u0444\u0444\u0435\u043A\u0442", contact: "\u041A\u043E\u043D\u0442\u0430\u043A\u0442", custom: "\u0421\u0432\u043E\u044F \u043C\u0435\u0442\u043A\u0430" });
var notifySchema = "neo.animation-notifies/1";
function normalizeNotifies(events, duration) {
  if (!Number.isFinite(duration) || duration <= 0) throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u0430\u044F \u0434\u043B\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0441\u0442\u044C \u043A\u043B\u0438\u043F\u0430.");
  if (!Array.isArray(events) || events.length > 128) throw Error("\u0414\u043E 128 \u043C\u0435\u0442\u043E\u043A \u043D\u0430 \u043A\u043B\u0438\u043F.");
  const ids = /* @__PURE__ */ new Set();
  return events.map((e) => {
    if (!e || typeof e.id !== "string" || !/^[a-zA-Z0-9_-]{1,36}$/.test(e.id) || ids.has(e.id)) throw Error("\u041D\u0435\u043E\u0434\u043D\u043E\u0437\u043D\u0430\u0447\u043D\u044B\u0439 ID \u043C\u0435\u0442\u043A\u0438.");
    ids.add(e.id);
    if (!Number.isFinite(e.time) || e.time < 0 || e.time >= duration) throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \u043C\u0435\u0442\u043A\u0438 \u0432 \u043A\u043B\u0438\u043F\u0435.");
    if (!Object.hasOwn(notifyKinds, e.kind)) throw Error("\u041D\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043D\u044B\u0439 \u0442\u0438\u043F \u043C\u0435\u0442\u043A\u0438.");
    if (typeof e.label !== "string" || !e.label.trim() || e.label.trim().length > 80) throw Error("\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u043C\u0435\u0442\u043A\u0438: \u043E\u0442 1 \u0434\u043E 80 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432.");
    return { id: e.id, time: e.time, kind: e.kind, label: e.label.trim() };
  }).sort((a, b) => a.time - b.time || a.id.localeCompare(b.id, "en"));
}
function crossingNotifies(events, duration, from, to, loop = false) {
  if (![duration, from, to].every(Number.isFinite) || duration <= 0 || to <= from || to < 0 || !events.length) return [];
  const first = loop ? Math.max(0, Math.floor(from / duration)) : 0, last = loop ? Math.floor(to / duration) : 0;
  if (last - first > 128 || !Number.isSafeInteger(last)) throw Error("\u0418\u043D\u0442\u0435\u0440\u0432\u0430\u043B \u0432\u043E\u0441\u043F\u0440\u043E\u0438\u0437\u0432\u0435\u0434\u0435\u043D\u0438\u044F \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0432\u0435\u043B\u0438\u043A.");
  const crossed = [];
  for (let cycle = first; cycle <= last; cycle++) {
    const start = cycle * duration;
    for (const event of events) {
      const at = start + event.time;
      if (at > from && at <= to) crossed.push({ ...event, cycle, absoluteTime: at });
    }
  }
  return crossed;
}
function normalizeNotifySheet(sheet, clips, assetHash) {
  if (!sheet || sheet.schema !== notifySchema || !Array.isArray(sheet.clips) || sheet.clips.length > 64) throw Error("\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0438 NEO.");
  if (!/^[a-f0-9]{64}$/.test(assetHash) || sheet.assetHash !== assetHash) throw Error("\u0420\u0430\u0437\u043C\u0435\u0442\u043A\u0430 \u043E\u0442\u043D\u043E\u0441\u0438\u0442\u0441\u044F \u043A \u0434\u0440\u0443\u0433\u043E\u043C\u0443 GLB.");
  const seen = /* @__PURE__ */ new Set(), source = new Map(clips.map((c) => [c.name, c.duration]));
  return { schema: notifySchema, assetHash, clips: sheet.clips.map((c) => {
    if (!c || seen.has(c.name) || !source.has(c.name) || !Number.isFinite(c.duration) || Math.abs(c.duration - source.get(c.name)) > 1e-6) throw Error("\u041D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u043E\u0434\u043D\u043E\u0437\u043D\u0430\u0447\u043D\u044B\u0439 \u043A\u043B\u0438\u043F \u0441 \u0443\u043A\u0430\u0437\u0430\u043D\u043D\u043E\u0439 \u0434\u043B\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0441\u0442\u044C\u044E.");
    seen.add(c.name);
    const duration = source.get(c.name);
    return { name: c.name, duration, events: normalizeNotifies(c.events, duration) };
  }) };
}

// studio/asset-inspector.mjs
var asset_inspector_exports = {};
__export(asset_inspector_exports, {
  inspectGlbManifest: () => inspectGlbManifest,
  readGlbManifest: () => readGlbManifest
});
var maxBytes = 25 * 1024 ** 2;
var rows = (doc, key) => Array.isArray(doc[key]) ? doc[key] : [];
var count = (x) => Number.isSafeInteger(x) && x >= 0 ? x : 0;
var by = (list, id) => Number.isInteger(id) && id >= 0 ? list[id] : void 0;
var name = (row, fallback) => typeof row?.name === "string" && row.name.trim() ? row.name : fallback;
var coreSlots = ["normal", "occlusion", "emissive"];
function readGlbManifest(data) {
  const view = ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data instanceof ArrayBuffer ? new Uint8Array(data) : null;
  if (!view || view.byteLength < 20 || view.byteLength > maxBytes) throw Error("\u041D\u0443\u0436\u0435\u043D GLB \u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 25 \u041C\u0438\u0411.");
  const v = new DataView(view.buffer, view.byteOffset, view.byteLength);
  if (v.getUint32(0, true) !== 1179937895 || v.getUint32(4, true) !== 2 || v.getUint32(8, true) !== view.byteLength) throw Error("\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D \u0437\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A GLB 2.0.");
  const length2 = v.getUint32(12, true);
  if (!length2 || length2 % 4 || length2 > view.byteLength - 20 || v.getUint32(16, true) !== 1313821514) throw Error("\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D JSON-\u0431\u043B\u043E\u043A GLB.");
  let cursor = 20 + length2;
  while (cursor < view.byteLength) {
    if (view.byteLength - cursor < 8) throw Error("\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D \u0431\u043B\u043E\u043A GLB.");
    const size = v.getUint32(cursor, true);
    if (size % 4 || size > view.byteLength - cursor - 8) throw Error("\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0451\u043D \u0431\u043B\u043E\u043A GLB.");
    cursor += 8 + size;
  }
  let d;
  try {
    d = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(view.subarray(20, 20 + length2)));
  } catch {
    throw Error("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C JSON-\u0431\u043B\u043E\u043A GLB.");
  }
  if (!d || d.asset?.version !== "2.0") throw Error("\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u0435\u0442\u0441\u044F glTF 2.0.");
  return d;
}
function inspectGlbManifest(d, bytes = 0) {
  const meshes = rows(d, "meshes"), access = rows(d, "accessors"), nodes = rows(d, "nodes"), scenes = rows(d, "scenes"), tex = rows(d, "textures"), images = rows(d, "images"), materials = rows(d, "materials"), views = rows(d, "bufferViews");
  const geometry = [], vertexSources = /* @__PURE__ */ new Set(), totals = { storedPrimitives: 0, triangles: 0, vertices: 0, sceneMeshInstances: 0, sceneTriangles: null, jointNodes: 0 };
  const meshTriangles = meshes.map((mesh, index) => {
    let sum = 0;
    for (const [primitive, p] of (Array.isArray(mesh?.primitives) ? mesh.primitives : []).entries()) {
      const attr = p?.attributes || {}, position = attr.POSITION;
      const cnt = count(by(access, p?.indices ?? position)?.count), mode = p?.mode ?? 4;
      const tris = mode === 4 ? Math.floor(cnt / 3) : mode === 5 || mode === 6 ? Math.max(0, cnt - 2) : 0;
      const vertices = count(by(access, position)?.count);
      if (vertices && !vertexSources.has(position)) {
        vertexSources.add(position);
        totals.vertices += vertices;
      }
      geometry.push({
        mesh: index,
        name: name(mesh, "\u0421\u0435\u0442\u043A\u0430 " + index),
        primitive,
        mode,
        triangles: tris,
        vertices,
        indexed: Number.isInteger(p?.indices),
        material: Number.isInteger(p?.material) ? p.material : null,
        attributes: Object.keys(attr),
        uvSets: Object.keys(attr).filter((k) => /^TEXCOORD_\d+$/.test(k)),
        skinWeightSets: Object.keys(attr).filter((k) => /^WEIGHTS_\d+$/.test(k) && Object.hasOwn(attr, k.replace("WEIGHTS_", "JOINTS_"))),
        morphTargets: Array.isArray(p?.targets) ? p.targets.length : 0
      });
      sum += tris;
    }
    totals.triangles += sum;
    return sum;
  });
  totals.storedPrimitives = geometry.length;
  const scene = by(scenes, d.scene ?? 0);
  if (Array.isArray(scene?.nodes)) {
    totals.sceneTriangles = 0;
    const seen = /* @__PURE__ */ new Set(), pending = [...scene.nodes];
    while (pending.length) {
      const id = pending.pop(), node = by(nodes, id);
      if (!node || seen.has(id)) continue;
      seen.add(id);
      if (by(meshTriangles, node.mesh) !== void 0) {
        totals.sceneMeshInstances++;
        totals.sceneTriangles += meshTriangles[node.mesh];
      }
      if (Array.isArray(node.children)) for (const child of node.children) pending.push(child);
    }
  }
  const allJoints = /* @__PURE__ */ new Set();
  const skeletons = rows(d, "skins").map((s, i) => {
    const joints = (Array.isArray(s?.joints) ? s.joints : []).filter((j) => by(nodes, j));
    for (const id of joints) allJoints.add(id);
    return { name: name(s, "\u0421\u043A\u0435\u043B\u0435\u0442 " + i), jointCount: joints.length, joints: joints.map((id) => ({ node: id, name: name(nodes[id], "\u041A\u043E\u0441\u0442\u044C " + id) })) };
  });
  totals.jointNodes = allJoints.size;
  const mapRef = (slot, value) => {
    const t = by(tex, value?.index);
    if (!t) return null;
    const source = t.extensions?.KHR_texture_basisu?.source ?? t.extensions?.EXT_texture_webp?.source ?? t.source;
    return { slot, texture: value.index, image: Number.isInteger(source) ? source : null, uv: value.texCoord ?? 0 };
  };
  const materialInfo = materials.map((m, i) => {
    const p = m?.pbrMetallicRoughness, info = [
      mapRef("baseColor", p?.baseColorTexture),
      mapRef("metallicRoughness", p?.metallicRoughnessTexture),
      ...coreSlots.map((key) => mapRef(key, m?.[key + "Texture"]))
    ];
    return { name: name(m, "\u041C\u0430\u0442\u0435\u0440\u0438\u0430\u043B " + i), alphaMode: m?.alphaMode ?? "OPAQUE", doubleSided: m?.doubleSided === true, maps: info.filter(Boolean), extensions: Object.keys(m?.extensions ?? {}) };
  });
  const animations = rows(d, "animations").map((a, i) => {
    let start = Infinity, end = -Infinity, known = true;
    const channels = {};
    for (const c of Array.isArray(a?.channels) ? a.channels : []) {
      const target = c?.target?.path, path = ["translation", "rotation", "scale", "weights", "pointer"].includes(target) ? target : "other";
      channels[path] = (channels[path] || 0) + 1;
      const sampler = by(a?.samplers ?? [], c?.sampler), input = by(access, sampler?.input);
      const from = input?.min?.[0], to = input?.max?.[0];
      if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) known = false;
      else {
        start = Math.min(start, from);
        end = Math.max(end, to);
      }
    }
    return { name: name(a, "\u041A\u043B\u0438\u043F " + i), duration: known && Number.isFinite(end) && Number.isFinite(start) ? end - start : null, channels };
  });
  return {
    schema: "neo.asset-inspection/1",
    bytes: count(bytes),
    totals,
    geometry,
    skeletons,
    animations,
    materials: materialInfo,
    nodes: nodes.map((n2, id) => ({ id, name: name(n2, "\u0423\u0437\u0435\u043B " + id), children: Array.isArray(n2?.children) ? n2.children : [], mesh: Number.isInteger(n2?.mesh) ? n2.mesh : null, skin: Number.isInteger(n2?.skin) ? n2.skin : null })),
    images: images.map((x, i) => ({ name: name(x, "\u0418\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435 " + i), mimeType: x?.mimeType ?? null, encodedBytes: Number.isInteger(x?.bufferView) ? count(by(views, x.bufferView)?.byteLength) : null })),
    extensions: { used: rows(d, "extensionsUsed"), required: rows(d, "extensionsRequired") }
  };
}

// studio/engine-api.js
var engineAuthoringVersion = "U1";
export {
  anatomy_exports as anatomy,
  body_exports as anatomyCore,
  animation_notifies_exports as animationNotifies,
  appendages_exports as appendages,
  assembly_exports as assembly,
  asset_inspector_exports as assetInspection,
  volume_csg_exports as csg,
  engineAuthoringVersion,
  environment_ingest_exports as environment,
  head_exports as head,
  environment_layers_exports as layers,
  light_analysis_exports as lighting,
  scene_materials_exports as materials,
  recipe_exports as recipe,
  skin_light_exports as skinLighting,
  anatomy_solid_exports as solidAnatomy,
  anatomy_surface_exports as surface,
  environment_surfaces_exports as surfaces,
  volume_fusion_exports as volume
};
