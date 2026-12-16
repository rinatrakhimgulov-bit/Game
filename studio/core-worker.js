// studio/volume-fusion.js
var clamp = (x, a, b) => Math.max(a, Math.min(b, x));
var sub = (a, b) => a.map((x, i) => x - b[i]);
var dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
var norm = (a) => Math.hypot(...a);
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
    const p = positions.slice(a * 3, a * 3 + 3), q = positions.slice(b * 3, b * 3 + 3), r = positions.slice(c * 3, c * 3 + 3), u = sub(q, p), v = sub(r, p), n2 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (dot(n2, sub(at(outside), at(inside))) < 0) indices.push(a, c, b);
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
    const p = s.positions.slice(a * 3, a * 3 + 3), q = s.positions.slice(b * 3, b * 3 + 3), r = s.positions.slice(c * 3, c * 3 + 3), u = sub(q, p), v = sub(r, p), cross5 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (norm(cross5) < 1e-14) degenerate++;
    volume += dot(p, [q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]]) / 6;
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      const k = Math.min(x, y) * n2 + Math.max(x, y), e = edges.get(k) || [0, 0];
      e[0]++;
      e[1] += x < y ? 1 : -1;
      edges.set(k, e);
    }
  }
  return { vertices: n2, triangles: s.indices.length / 3, components: new Set(parent.map((_, i) => find(i))).size, boundary: [...edges.values()].filter((e) => e[0] === 1).length, nonManifold: [...edges.values()].filter((e) => e[0] > 2).length, orientationErrors: [...edges.values()].filter((e) => e[0] === 2 && e[1] !== 0).length, degenerate, volume };
}

// studio/appendages.js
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
var sub2 = (a, b) => a.map((v, i) => v - b[i]);
var dot2 = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
var lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
var clamp2 = (v, a, b) => Math.max(a, Math.min(b, v));
function taperedCapsule(a, b, r0, r1, name) {
  if (![...a, ...b, r0, r1].every(Number.isFinite) || r0 <= 0 || r1 <= 0) throw Error("Invalid capsule");
  const d = sub2(b, a), dd = dot2(d, d);
  if (dd < 1e-12) throw Error("Zero length capsule");
  const r = Math.max(r0, r1);
  return { name, min: a.map((x, i) => Math.min(x, b[i]) - r), max: a.map((x, i) => Math.max(x, b[i]) + r), distance(x, y, z) {
    const p = [x, y, z], t = clamp2(dot2(sub2(p, a), d) / dd, 0, 1), c = lerp(a, b, t);
    return Math.hypot(...sub2(p, c)) - (r0 + (r1 - r0) * t);
  } };
}
function ellipsoidVolume(c, r, name) {
  if (![...c, ...r].every(Number.isFinite) || r.some((x) => x <= 0)) throw Error("Invalid ellipsoid");
  return { name, min: c.map((v, i) => v - r[i]), max: c.map((v, i) => v + r[i]), distance(x, y, z) {
    return (Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]) - 1) * Math.min(...r);
  } };
}
function buildAppendageVolumes(input) {
  const r = normalizeDigitRecipe(input), p = r.parameters, S = r.scale, sign = r.side === "R" ? 1 : -1, volumes = [], anchors = {}, digits = [];
  const point = (v) => [v[0] * S * sign, v[1] * S, v[2] * S];
  const ell = (name, c, r2) => volumes.push(ellipsoidVolume(point(c), r2.map((v) => v * S), name));
  const capsule = (name, a, b, r0, r1) => volumes.push(taperedCapsule(point(a), point(b), r0 * S, r1 * S, name));
  const anchor = (name, v) => anchors[name] = point(v);
  const chain2 = (name, start, lengths, directions, radii) => {
    let a = start;
    const points = [point(a)];
    anchor(name + "_base", a);
    for (let i = 0; i < lengths.length; i++) {
      const d = directions[i], norm3 = Math.hypot(...d), b = a.map((v, k) => v + lengths[i] * d[k] / norm3);
      capsule(name + "_" + i, a, b, radii[i], radii[i + 1]);
      anchor(name + "_joint_" + (i + 1), b);
      points.push(point(b));
      a = b;
    }
    digits.push({ name, points });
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
      const len2 = lengths[i] * p.length * p.digitLength, rr = radii[i] * p.digitThickness;
      const sx = xs[i] * p.spread * 0.22 + (i === 0 ? p.thumb * 0.13 : 0), start = [W * xs[i], T * 0.43, L * (0.95 - 0.075 * Math.abs(xs[i]))];
      const fractions = i === 0 ? [0.58, 0.42] : [0.48, 0.3, 0.22], angles = fractions.map((_, j) => p.curl * (0.15 + 0.34 * j));
      chain2(names[i], start, fractions.map((v) => v * len2), angles.map((a) => [sx, -Math.sin(a) * 0.5, Math.cos(a)]), fractions.map((_, j) => rr * (1 - j * 0.12)).concat(rr * 0.67));
    }
  }
  return { recipe: r, volumes, anchors, digits, units: "metres" };
}
function generateAppendage(input, claw = 0) {
  const v = buildAppendageVolumes(input);
  if (!Number.isFinite(claw) || claw < 0 || claw > 1) throw Error("Invalid claw");
  if (claw > 0) for (const { points, name } of v.digits) {
    const tip = points.at(-1), prev = points.at(-2), len2 = Math.hypot(...sub2(tip, prev));
    const mid = tip.map((x, i) => x + (x - prev[i]) * 0.019 * claw / len2);
    const end = mid.map((x, i) => x + [0, 0.011, 0.018][i] * claw);
    v.volumes.push(taperedCapsule(tip, mid, 5e-3, 38e-4, name + "_claw"), taperedCapsule(mid, end, 38e-4, 16e-4, name + "_point"));
    v.anchors[name + "_tip"] = end;
  }
  const mesh = fuseVolumes(v.volumes, { resolution: v.recipe.resolution, blend: 15e-4 * v.recipe.scale });
  mesh.name = v.recipe.side + "_" + v.recipe.kind;
  const audit = auditSurface(mesh);
  return { segments: [mesh], anchors: v.anchors, digits: v.digits, recipe: v.recipe, units: "metres", topology: "implicit-fused-appendage", rigged: false, audit };
}

// studio/recipe.js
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
var add = (a, b) => a.map((v, i) => v + b[i]);
var sub3 = (a, b) => a.map((v, i) => v - b[i]);
var mul = (a, s) => a.map((v) => v * s);
var dot3 = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
var cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
var unit = (a) => mul(a, 1 / Math.hypot(...a));
var lerp2 = (a, b, t) => add(a, mul(sub3(b, a), t));
function sweep(name, start, end, profile, sides2 = 32) {
  if (!Number.isInteger(sides2) || sides2 < 8 || sides2 > 64 || !Array.isArray(profile) || profile.length < 2 || Math.hypot(...sub3(end, start)) < 1e-5) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043F\u0440\u043E\u0444\u0438\u043B\u044C");
  const axis = unit(sub3(end, start)), ref = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1], ex = unit(sub3(ref, mul(axis, dot3(ref, axis)))), ez = cross(ex, axis);
  const positions = [], indices = [], uv = [];
  let last = -1;
  for (const [t, rx, rz, offset = 0] of profile) {
    if (![t, rx, rz, offset].every(Number.isFinite) || t < 0 || t > 1 || t <= last || rx <= 0 || rz <= 0) throw Error("\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0435 \u0441\u0435\u0447\u0435\u043D\u0438\u0435");
    last = t;
    const c = add(lerp2(start, end, t), mul(ez, offset));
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
    positions.push(...add(lerp2(start, end, t), mul(ez, offset)));
    uv.push(0.5, t);
    const k = forward ? 0 : lastRing;
    for (let i = 0; i < sides2; i++) {
      const a = k + i, b = k + (i + 1) % sides2;
      indices.push(center, ...forward ? [a, b] : [b, a]);
    }
  }
  return { name, positions, indices, uv };
}

// studio/volume-csg.js
function validate(v) {
  if (!v || !Array.isArray(v.min) || !Array.isArray(v.max) || v.min.length !== 3 || v.max.length !== 3 || !v.min.every(Number.isFinite) || !v.max.every(Number.isFinite) || v.min.some((x, i) => x >= v.max[i]) || typeof v.distance !== "function") throw Error("Invalid volume");
}
function unionVolumes(volumes, blend = 0, name = "union") {
  if (!Array.isArray(volumes) || !volumes.length || !Number.isFinite(blend) || blend < 0 || blend > 0.03) throw Error("Invalid union");
  volumes.forEach(validate);
  return { name, min: [0, 1, 2].map((i) => Math.min(...volumes.map((v) => v.min[i])) - blend), max: [0, 1, 2].map((i) => Math.max(...volumes.map((v) => v.max[i])) + blend), distance(x, y, z) {
    let d = Infinity;
    for (const v of volumes) d = smoothMin(d, v.distance(x, y, z), blend);
    return d;
  } };
}
function subtractVolumes(base, cutters, blend = 0, name = "difference") {
  validate(base);
  if (!Array.isArray(cutters) || !Number.isFinite(blend) || blend < 0 || blend > 0.03) throw Error("Invalid difference");
  cutters.forEach(validate);
  return { name, min: base.min.slice(), max: base.max.slice(), distance(x, y, z) {
    let d = base.distance(x, y, z);
    for (const v of cutters) d = -smoothMin(-d, v.distance(x, y, z), blend);
    return d;
  } };
}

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
function loft(rows, planes, name) {
  const min = [-Math.max(...rows.map((r) => r[1])), rows[0][0], Math.min(...rows.map((r) => r[2]))];
  const max = [-min[0], rows.at(-1)[0], Math.max(...rows.map((r) => r[3]))];
  const xs = rows.map((r) => r[0]), width = curve(xs, rows.map((r) => r[1] ** 2)), center = curve(xs, rows.map((r) => (r[2] + r[3]) * 0.5)), depth2 = curve(xs, rows.map((r) => ((r[3] - r[2]) * 0.5) ** 2));
  return { name, min, max, distance(x, y, z) {
    const yy = clamp3(y, min[1], max[1]);
    let i = 0;
    while (i < rows.length - 2 && yy > rows[i + 1][0]) i++;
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
  const rows = [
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
  const skinCore = loft(rows.map((x) => row(...x)), q.planes, "facial_envelope");
  const skullRows = rows.slice(4).map(([y, w, b, f]) => row(y, w * 0.88, b * 0.9, f * 0.85));
  const cranial = loft(skullRows, q.planes * 0.6, "cranial_vault");
  const skullPositive = [cranial], skullCuts = [], jaw = [], positive = [skinCore], cutters = [], eyes = [], anchors = {}, muscleVolumes = [];
  const add2 = (n2, c, rad) => positive.push(vol(n2, c, rad));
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
    add2(side + "_malar", [zyg[0] * 0.9, zyg[1], zyg[2] - 6e-3], [0.019, 0.02, 0.03]);
    add2(side + "_supraorbital", [x(nx), 0.157, 0.041], [0.027, 0.011 * q.browRidge, 0.034 * p.brow]);
    cut(side + "_orbit", [x(nx), ey, ez + 0.018], [er * 1.09, er * 0.69 * q.lidOpening, 0.025]);
    eyes.push({ name: side + "_eye", volume: vol(side + "_eye", eye, [er, er, er]) });
    const ear = [x(0.069 * W * q.earProjection), 0.111, -0.013];
    add2(side + "_ear", ear, [0.013 * p.earSize, 0.03 * p.earSize, 0.02 * p.earSize]);
    cut(side + "_concha", [ear[0] + x(6e-3), 0.112, -1e-3], [7e-3 * p.earSize, 0.016 * p.earSize, 0.012 * p.earSize]);
    mark(side + "_ear", ear);
    add2(side + "_ala", [x(0.01 * p.noseWidth), 0.094, 0.074], [0.01 * p.noseWidth * q.ala, 9e-3, 0.012]);
    mark(side + "_mouth_corner", [x(mw), 0.062, lipZ]);
    mark("mouth_" + side, [x(mw), 0.062, lipZ]);
  }
  add2("nasal_bridge", [0, 0.124, 0.065], [0.01 * p.noseWidth, 0.028 * p.noseLength, 0.014 * p.noseProjection * q.bridge]);
  const tip = 0.073 + 0.01 * p.noseProjection * q.nasalTip;
  add2("nasal_tip", [0, 0.099, tip], [0.01 * p.noseWidth, 0.011, 0.013 * p.noseProjection * q.nasalTip]);
  mark("nose_tip", [0, 0.099, tip + 0.015 * p.noseProjection * q.nasalTip]);
  add2("orbicularis_muzzle", [0, 0.061, lipZ - 8e-3], [mw * 1.12, 0.021, 0.015]);
  add2("upper_lip", [0, 0.067, lipZ + 4e-3], [mw, 6e-3 * p.lipVolume * q.lipShape, 0.011]);
  add2("lower_lip", [0, 0.056, lipZ + 4e-3], [mw * 0.94, 7e-3 * p.lipVolume * q.lipShape, 0.01]);
  cut("mouth_line", [0, 0.0615, lipZ + 0.016], [mw * 0.91, 24e-4, 0.019]);
  const skin = subtractVolumes(unionVolumes(positive, 6e-3 * S, "face_skin"), cutters, 7e-4 * S, "head_skin");
  const skull = subtractVolumes(unionVolumes(skullPositive, 3e-3 * S, "cranium"), skullCuts, 5e-4 * S, "skull_envelope");
  jaw.push(beam("mandibular_symphysis", [-0.015 * p.chin, 0.03, 0.038 * q.chinDepth], [0.015 * p.chin, 0.03, 0.038 * q.chinDepth], 0.012, 0.012));
  const mandible = unionVolumes(jaw, 4e-3 * S, "mandible_envelope");
  return { recipe: r, skin, eyes, anchors, units: "metres", diagnostic: { skull, mandible, muscleVolumes } };
}

// studio/skull.js
var SKULL_RANGES = { archWidth: [0.85, 1.15, 1], archDepth: [0.85, 1.15, 1], orbitSize: [0.9, 1.12, 1], ramusWidth: [0.85, 1.2, 1], jawOpen: [0, 32, 0], fang: [0, 1, 0] };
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
function rail(name, points, widths, heights) {
  const pad = Math.max(...widths, ...heights), min = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])) - pad), max = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])) + pad);
  const links = points.slice(1).map((b, i) => {
    const a = points[i], d = sub4(b, a), l2 = d.reduce((s, v) => s + v * v, 0), h = Math.hypot(d[0], d[2]) || 1;
    return { a, d, l2, n: [-d[2] / h, 0, d[0] / h], w0: widths[i], w1: widths[i + 1], h0: heights[i], h1: heights[i + 1] };
  });
  return { name, min, max, distance(x, y, z) {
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
function crown(name, c, tan, radii, power) {
  const n2 = [-tan[1], tan[0]], pad = Math.max(...radii);
  return { name, min: c.map((v) => v - pad), max: c.map((v) => v + pad), distance(x, y, z) {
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
  const ring = (name, y, lower2, w, h) => {
    const W2 = 0.031 * s.archWidth * (lower2 ? 0.94 : 1), D2 = 0.039 * s.archDepth, Z = 0.02 - (lower2 ? 15e-4 : 0), pad = Math.max(w, h) * 1.4;
    return { name, min: pt([-W2 - pad, y - pad, Z - D2 * 0.38 - pad]), max: pt([W2 + pad, y + pad, Z + D2 + pad]), distance(x, yy, z) {
      x /= S;
      yy /= S * Y;
      z /= S;
      const t = clamp4(Math.atan2(x / W2, (z - Z) / D2), -1.95, 1.95), a = arch(t, lower2), ch = Math.max(0, Math.cos(t));
      const cy = y - (lower2 ? 2e-3 * ch : 0), height = h * (lower2 ? 1 + 0.24 * ch : 1);
      return (Math.hypot((x - a[0]) / w, (z - a[2]) / w, (yy - cy) / height) - 1) * Math.min(w * S, height * S * Y);
    } };
  };
  const regions = [], cutters = [], mand = [], teeth = [], anchors = { ...frame2.anchors };
  const add2 = (n2, c, rad) => regions.push(ell(n2, c, rad)), cut = (n2, c, rad) => cutters.push(ell(n2, c, rad));
  const vaultY = (y) => y > 0.16 ? 0.16 + (y - 0.16) * q.vault : y;
  const cranialRows = [[0.081, 2e-3, -0.046, -0.04], [0.087, 0.024, -0.065, -0.01], [0.099, 0.044, -0.078, 9e-3], [0.117, 0.051, -0.085, 0.035], [0.133, 0.059, -0.089, 0.051], [0.151, 0.066, -0.092, 0.058], [0.17, 0.067, -0.091, 0.058], [0.19, 0.062, -0.083, 0.055], [0.209, 0.051, -0.07, 0.045], [0.227, 0.03, -0.05, 0.024], [0.239, 8e-4, -0.021, -0.019]];
  regions.push(loft(cranialRows.map(([y, w, b, f]) => [vaultY(y) * S * Y, w * W * q.temple * S, b * D * S, f * q.forehead * S]), q.planes * 0.22, "cranial_vault_frontal_occipital"));
  add2("sphenoid_base", [0, 0.12, -0.012], [0.047 * W, 0.021, 0.037]);
  add2("occipital_base", [0, 0.1, -0.052 * D], [0.04 * W, 0.022, 0.035 * D]);
  cut("foramen_magnum", [0, 0.08, -0.045 * D], [0.014, 0.016, 0.018]);
  add2("nasal_bridge", [0, 0.142, 0.046], [9e-3, 0.014, 0.013]);
  const faceRows = [[0.068, 0.022, 5e-3, 0.044], [0.076, 0.034, -3e-3, 0.061], [0.09, 0.038, -6e-3, 0.061], [0.105, 0.046, -7e-3, 0.056], [0.119, 0.043, -4e-3, 0.048], [0.132, 0.025, 5e-3, 0.049], [0.142, 0.012, 0.014, 0.05], [0.15, 5e-3, 0.03, 0.041]];
  regions.push(loft(faceRows.map(([y, w, b, f]) => [y * S * Y, w * W * S, b * S, f * S]), 0.32, "maxillary_plate"));
  regions.push(ring("upper_alveolar_arch", 0.076, false, 68e-4, 75e-4));
  add2("hard_palate", [0, 0.078, 0.024], [0.03 * s.archWidth, 7e-3, 0.036 * s.archDepth]);
  mand.push(ring("mandibular_body", 0.041, true, 78e-4, 0.01));
  mand.push(ell("chin_symphysis", [0, 0.031, 0.02 + 0.035 * s.archDepth], [0.02 * p.chin, 0.01, 0.01]));
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R", x = (v) => sign * v;
    const eye = frame2.anchors[side + "_eye_center"].map((v, i) => v / (i === 1 ? S * Y : S));
    const c = [x(0.049 * J), 0.101, -0.029], g2 = [x(0.049 * J), 0.048, -0.022];
    anchors[side + "_tmj"] = pt(c);
    anchors[side + "_jaw_angle"] = pt(g2);
    add2(side + "_temporal", [x(0.047 * W), 0.132, -0.034], [0.015, 0.019, 0.027]);
    add2(side + "_articular_eminence", [x(0.049 * J), 0.116, -0.024], [0.012, 0.013, 0.018]);
    cut(side + "_mandibular_fossa", [x(0.049 * J), 0.101, -0.029], [0.011, 0.01, 9e-3]);
    add2(side + "_supraorbital", [x(0.033), 0.157, 0.041], [0.026, 0.01 * q.browRidge, 0.019]);
    add2(side + "_zygomatic", [x(0.046 * W * q.zygoma), 0.122, 0.027], [0.016, 0.016, 0.023]);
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
      const name = (isLower ? "lower" : "upper") + "_" + (sign < 0 ? "L" : "R") + "_" + types[i];
      const center = pt(c);
      const root = ell(name + "_root", [c[0], isLower ? 0.046 : 0.076, c[2]], [half * 0.62, 7e-3, depth * 0.7]);
      const tooth = crown(name, center, tangent, [half * S, vertical * S * Y, depth * S], i === 2 ? 2 : 3.1);
      const neck = ell(name + "_neck", [c[0], isLower ? 0.051 : 0.071, c[2]], [half * 0.8, 45e-4, depth * 0.82]);
      teeth.push({ name, lower: isLower, center, radius: half * S, volume: unionVolumes([tooth, neck, root], 6e-4 * S, name) });
      anchors[name + "_center"] = center;
    }
  }
  const pivot = pt([0, 0.101, -0.029]);
  anchors.skull_jaw_pivot = pivot;
  return { recipe: { ...r, skull: s }, regions, mandibleRegions: mand, upper, lower, teeth, anchors, pivot, units: "metres" };
}

// studio/face-muscles.js
var TISSUE_RANGES = { masseter: [0.65, 1.35, 1], temporalis: [0.65, 1.35, 1], cheek: [0.65, 1.35, 1], mouth: [0.65, 1.35, 1], orbit: [0.65, 1.35, 1], forehead: [0.65, 1.35, 1] };
function normalizeTissue(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("Invalid tissue recipe");
  for (const k of Object.keys(input)) if (!Object.hasOwn(TISSUE_RANGES, k)) throw Error("Unknown tissue " + k);
  return Object.fromEntries(Object.entries(TISSUE_RANGES).map(([k, [lo, hi, d]]) => {
    const v = input[k] ?? d;
    if (!Number.isFinite(v) || v < lo || v > hi) throw Error("Invalid tissue " + k);
    return [k, v];
  }));
}

// studio/head-fit.js
var FIT_RANGES = { enabled: [0, 1, 0], thickness: [2, 8, 4], cheekPlane: [0, 1, 0.55], noseForm: [0.75, 1.25, 1], lipForm: [0.75, 1.25, 1], eyeOpening: [0.75, 1.25, 1] };
var POSE_RANGES = { browL: [-1, 1, 0], browR: [-1, 1, 0], cornerL: [-1, 1, 0], cornerR: [-1, 1, 0] };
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
var clamp5 = (v, a, b) => Math.max(a, Math.min(b, v));
var smooth = (t) => {
  t = clamp5(t, 0, 1);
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
  const rows = [[-0.02, 0.03, -0.049, 0.021], [5e-3, 0.038, -0.052, 0.035], [0.023, 0.04 * p.chin, -0.057, 0.064 * q.chinDepth], [0.042, 0.052 * J, -0.069, 0.072 * q.chinDepth], [0.064, 0.057 * J, -0.08 * D, 0.073 * q.muzzle], [0.087, 0.06 * W, -0.088 * D, 0.071], [0.11, 0.07 * W * q.zygoma, -0.094 * D, 0.073], [0.133, 0.067 * W * q.temple, -0.094 * D, 0.068], [0.153, 0.065 * W * q.temple, -0.092 * D, 0.066 * q.forehead], [0.174, 0.065 * W, -0.092 * D, 0.066 * q.forehead], [0.195, 0.06 * W, -0.082 * D, 0.06 * q.forehead], [0.215, 0.046 * W, -0.07 * D, 0.047], [0.233, 0.03 * W, -0.047 * D, 0.025], [0.243, 0.016 * W, -0.032 * D, 2e-3], [0.248, 1e-3, -0.017, -0.015]];
  const guides = [];
  const margin = f.thickness * 1e-3 * S;
  for (const row of rows) {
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
  const base = loft(rows.map(([y, w, back, front]) => [y * S * Y, w * S, back * S, front * S]), 0.32, "fitted_core");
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
    const u = clamp5(X / mw, 0, 1), lipEnvelope = Math.exp(-((X / (mw * 0.82)) ** 4));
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
  const ell = (name, c, v) => ellipsoidVolume(pt(c), pt(v), name), positive = [field], cutters = [], eyes = [], anchors = { ...b.anchors };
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
  const ell = (name, c, v) => ellipsoidVolume(pos(c), rad(v), name);
  const add2 = (name, c, v) => positive.push(ell(name, c, v)), cut = (name, c, v) => cutters.push(ell(name, c, v)), anchor = (name, c) => anchors[name] = pos(c);
  add2("cranium", [0, 0.142, -0.01], [0.073 * p.craniumWidth, 0.094, 0.084 * p.craniumDepth]);
  add2("midface", [0, morph(0.102, 0.112), morph(0.03, 0.015)], [morph(0.062, 0.06) * p.craniumWidth, morph(0.064, 0.061), morph(0.052, 0.061)]);
  add2("mandible", [0, morph(0.053, 0.057), morph(0.019, 6e-3)], [morph(0.056, 0.05) * p.jawWidth, 0.047, 0.06]);
  add2("chin", [0, morph(0.026, 0.029), morph(0.057, 0.044)], [morph(0.035, 0.032) * p.chin, morph(0.025, 0.022), morph(0.025, 0.021)]);
  add2("neck_attachment", [0, 0.012, -0.015], [0.039, 0.028, 0.039]);
  anchor("neck_attachment", [0, 0, -0.015]);
  anchor("chin", [0, 0.024, morph(0.078, 0.064)]);
  const nx = 0.035 * p.eyeSpacing, ey = 0.139, ez = morph(0.075, 0.061), er = 0.012 * p.eyeSize;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "L" : "R";
    add2(side + "_cheek", [sign * morph(0.046, 0.039), morph(0.11, 0.114), morph(0.041, 0.023)], [morph(0.027, 0.025) * p.cheek, 0.03, morph(0.037, 0.045)]);
    add2(side + "_brow", [sign * nx, morph(0.16, 0.155), morph(0.057, 0.039)], [morph(0.027, 0.03), morph(0.013, 0.01) * p.brow, morph(0.028, 0.036)]);
    const c = [sign * nx, ey, ez];
    cut(side + "_orbit", [sign * nx, ey, ez + morph(9e-3, 0.013)], [er * morph(1.52, 1.65), er * morph(1.24, 1.15), er * morph(2, 1.8)]);
    if (form > 0) cut(side + "_buccal", [sign * 0.047, 0.079, 0.08], [0.018, 0.02, 0.019 * form]);
    eyes.push({ name: side + "_eye", volume: ell(side + "_eye", c, [er, er, er]) });
    anchor(side + "_eye_center", c);
    add2(side + "_ear", [sign * 0.069 * p.craniumWidth, 0.112, -0.01], [0.013 * p.earSize, 0.032 * p.earSize, 0.021 * p.earSize]);
    cut(side + "_ear_concha", [sign * 0.077 * p.craniumWidth, 0.113, 2e-3], [6e-3 * p.earSize, 0.017 * p.earSize, 0.012 * p.earSize]);
    anchor(side + "_ear", [sign * 0.069 * p.craniumWidth, 0.112, -0.01]);
    add2(side + "_nose_wing", [sign * 0.01 * p.noseWidth, 0.094, morph(0.081, 0.071)], [morph(0.012, 9e-3) * p.noseWidth, morph(0.01, 8e-3), morph(0.012, 0.01)]);
  }
  add2("nose_bridge", [0, morph(0.13, 0.122), morph(0.074, 0.064)], [0.01 * p.noseWidth, 0.029 * p.noseLength, 0.014 * p.noseProjection]);
  add2("nose_tip", [0, 0.099, morph(0.085, 0.074) + 9e-3 * p.noseProjection], [morph(0.013, 0.011) * p.noseWidth, 0.013 * p.noseLength, 0.016 * p.noseProjection]);
  anchor("nose_tip", [0, 0.099, morph(0.085, 0.074) + 0.025 * p.noseProjection]);
  const mw = 0.027 * p.mouthWidth, lv = p.lipVolume;
  add2("upper_lip", [0, 0.067, morph(0.074, 0.06)], [mw, morph(7e-3, 5e-3) * lv, morph(0.011, 9e-3) * lv]);
  add2("lower_lip", [0, 0.054, morph(0.074, 0.06)], [mw * 0.94, morph(8e-3, 6e-3) * lv, morph(0.011, 9e-3) * lv]);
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

// studio/assembly.js
var sub5 = (a, b) => a.map((v, i) => v - b[i]);
var unit2 = (a) => a.map((v) => v / Math.hypot(...a));
var cross2 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function createAssemblyDetails() {
  return { head: { ...createHeadRecipe(), resolution: 84 }, hand: { ...createDigitRecipe("hand"), resolution: 84 }, foot: { ...createDigitRecipe("foot"), resolution: 84 } };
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
function mapMesh(mesh, name, transform) {
  const positions = [];
  for (let i = 0; i < mesh.positions.length; i += 3) positions.push(...transform(mesh.positions.slice(i, i + 3)));
  return { ...mesh, name, positions, indices: mesh.indices.slice(), uv: mesh.uv.slice() };
}
function attachExtremities(p, s, d, anchors, segments, options = {}) {
  const H = p.height, attachments = [];
  function attach(name, model, origin, target2, transform) {
    for (const m of model.segments) segments.push(mapMesh(m, name === "head" ? m.name : name, transform));
    for (const [k, v] of Object.entries(model.anchors)) anchors[name + "_" + k] = transform(v);
    const mapped = transform(origin), error = Math.hypot(...sub5(mapped, target2));
    attachments.push({ name, origin: mapped, target: target2.slice(), error });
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
  const y = unit2(sub5(wrist, elbow)), x = unit2(cross2(y, [0, 0, 1])), z = cross2(x, y);
  return (q) => wrist.map((v, i) => v + scale * (x[i] * (q[0] - o[0]) + y[i] * (q[1] - o[1]) + z[i] * (q[2] - o[2])));
}

// studio/core/sculpt.js
var modes = ["draw", "flatten", "pinch", "grab"];
var dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
var len = (a) => Math.hypot(...a);
var vector = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
function normalizeSculpt(input = []) {
  if (!Array.isArray(input) || input.length > 48) throw Error("\u0414\u043E 48 \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u0439 \u0441\u043A\u0443\u043B\u044C\u043F\u0442\u0438\u043D\u0433\u0430");
  return input.map((s) => {
    if (!s || !modes.includes(s.mode) || !vector(s.center) || !vector(s.direction) || !Number.isFinite(s.radius) || s.radius < 0.012 || s.radius > 0.14 || !Number.isFinite(s.strength) || Math.abs(s.strength) > 0.18 || s.mirror !== void 0 && typeof s.mirror !== "boolean" || s.center.some((v) => Math.abs(v) > 4) || len(s.direction) < 0.95 || len(s.direction) > 1.05 || ["flatten", "pinch"].includes(s.mode) && s.strength < 0 || Object.keys(s).some((k) => !["mode", "center", "direction", "radius", "strength", "mirror"].includes(k)))
      throw Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u0430\u044F \u043E\u043F\u0435\u0440\u0430\u0446\u0438\u044F \u0441\u043A\u0443\u043B\u044C\u043F\u0442\u0438\u043D\u0433\u0430");
    const magnitude = len(s.direction);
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
function cross3(p, a, b, c) {
  const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
  const u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
  return [y * w - z * v, z * u - x * w, x * v - y * u];
}
function checkFaces(before, after, indices) {
  let minRatio = 1, minCos = 1;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    const n2 = cross3(before, a, b, c), m = cross3(after, a, b, c), l = len(n2), k = len(m);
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
var styleRanges = { planes: [0, 1, 0], definition: [0, 1, 0], taper: [0, 1, 0], landmarks: [0, 1, 0], faceStyle: [0, 1, 0] };
var mix = (a, b, t) => a + (b - a) * t;
var clamp6 = (v, a, b) => Math.max(a, Math.min(b, v));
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
function shapedLimb(name, a, b, r0, r1, amount, depth) {
  const D = b.map((v2, i) => v2 - a[i]), L = Math.hypot(...D), d = D.map((v2) => v2 / L);
  const h = Math.hypot(d[0], d[1]), u = h > 1e-8 ? [d[1] / h, -d[0] / h, 0] : [1, 0, 0];
  const v = [-d[2] * u[1], d[2] * u[0], d[0] * u[1] - d[1] * u[0]];
  const pad = Math.max(r0, r1) * 1.6;
  return { name, min: a.map((x, i) => Math.min(x, b[i]) - pad), max: a.map((x, i) => Math.max(x, b[i]) + pad), distance(x, y, z) {
    x -= a[0];
    y -= a[1];
    z -= a[2];
    const axial = x * d[0] + y * d[1] + z * d[2], t = clamp6(axial / L, 0, 1);
    const radius = mix(r0, r1, t) * (1 + amount * 0.14 * Math.sin(Math.PI * t) - amount * 0.12 * Math.sin(Math.PI * t) ** 4 * t);
    const shape = amount * Math.sin(Math.PI * t), rx = radius * (1 - 0.12 * shape), rz = radius * (1 + depth * shape);
    const cross5 = Math.hypot((x * u[0] + y * u[1] + z * u[2]) / rx, (x * v[0] + y * v[1] + z * v[2]) / rz, (axial - t * L) / radius);
    return (cross5 - 1) * Math.min(rx, rz, radius);
  } };
}
function stylizedFace(params, style, mutant) {
  const k = style.faceStyle;
  if (!k) return params;
  const target = mutant ? { craniumWidth: 0.9, craniumDepth: 1.04, cheek: 1.19, brow: 1.28, eyeSize: 0.88, noseWidth: 0.82, noseProjection: 0.77, lipVolume: 0.72, mouthWidth: 1.22, chin: 0.85, earSize: 0.88 } : { craniumWidth: 0.96, cheek: 1.12, brow: 1.18, eyeSize: 0.96, noseWidth: 0.94, noseProjection: 1.08, lipVolume: 0.9, mouthWidth: 1.04, chin: 1.08 };
  return { ...params, ...Object.fromEntries(Object.entries(target).map(([key, value]) => [key, mix(params[key], value, k)])) };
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
var mix2 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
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
  function joint(name, parent, q) {
    if (anchors[name] || parent && !anchors[parent] || !q.every(Number.isFinite)) throw Error("Invalid joint " + name);
    anchors[name] = q;
    bones.push({ name, parent, point: q });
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
  const sternum = shift(mix2(chest, cervical, 0.7), 0, -6e-3 * H, H * p.chestDepth * 0.41);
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
    anchors[tag + "scapula"] = shift(mix2(chest, sh, 0.54), 0, -0.011 * H, -p.chestDepth * H * 0.386);
    const arm = H * p.armRatio * (1 + m.arms + bias2 * 0.56), u = arm * s.upperArm, l = arm - u;
    const spread = p.armSpread, down = Math.sqrt(1 - spread ** 2);
    const elbow = joint(tag + "elbow", tag + "shoulder", shift(sh, sign * u * spread, -u * down * Math.cos(0.09), -u * down * Math.sin(0.09)));
    const wrist = joint(tag + "wrist", tag + "elbow", shift(elbow, sign * l * spread, -l * down * Math.cos(s.elbowFlex), l * down * Math.sin(s.elbowFlex)));
    joint(tag + "palm", tag + "wrist", mix2(elbow, wrist, 1 + 0.044 * H * p.hand / l));
    const hand = buildAppendageVolumes(handDetails(m, side));
    const project = handTransform(wrist, elbow, H * 0.103 * p.hand / handSpan, hand.anchors.attachment);
    for (const { name, points } of hand.digits) {
      let parent = tag + "palm";
      for (const [i, q] of points.entries()) {
        const key = tag + name + "_" + i;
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
  const shaft = (name, start, end, r, shape = [[0, 1.3], [0.08, 1.45], [0.24, 0.93], [0.68, 0.78], [0.91, 1.31], [1, 1.15]]) => {
    segments.push(sweep(name, start, end, shape.map(([t, x, z = x]) => [t, r * x, r * z]), 12));
  };
  const arc = (name, pts, r) => pts.slice(1).forEach((b, i) => shaft(name + i, mix2(pts[i], b, -0.045), mix2(pts[i], b, 1.045), r, [[0, 1], [1, 0.93]]));
  const points = [a.pelvis, a.waist, a.chest, a.cervical, a.neck];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
    const c = mix2(points[i], points[i + 1], j / 5), d = mix2(points[i], points[i + 1], (j + 0.94) / 5);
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
      const u = i / 9, c = mix2(a.cervical, a.waist, 0.09 + 0.73 * u), width = p.shoulder * (0.222 + 0.135 * Math.sin(u * 2.9)) * f.cfg.posture.ribWidth;
      const path = Array.from({ length: 10 }, (_, j) => {
        const t = Math.PI * j / 9 * (i > 7 ? 0.69 : 0.96);
        return at(c, 8e-3 + width * Math.sin(t), -0.019 * j / 9, -p.chestDepth * 0.404 * Math.cos(t));
      });
      path[0] = shift(c, 0, 0, -0.023 * H);
      if (i < 7) path.push(at(a.sternum, 0, -0.015 * i, 0));
      arc(k + "rib" + i + "_", path, 32e-4 * H);
    }
    arc(k + "clavicle", [a[k + "clavicle"], at(mix2(a[k + "clavicle"], sh, 0.6), 0, 7e-3, 4e-3), sh], 6e-3 * H);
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
    for (const name of ["thumb", "index", "middle", "ring", "little"]) {
      let start = wr;
      for (let j = 0; j < (name === "thumb" ? 3 : 4); j++) {
        const end = a[k + name + "_" + j];
        shaft(k + name + j, start, end, H * (38e-4 - j * 52e-5));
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
var cross4 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function chain(points) {
  const q = [];
  for (const p of points) {
    while (q.length > 1 && cross4(q.at(-2), q.at(-1), p) <= 0) q.pop();
    q.push(p);
  }
  return q.slice(0, -1);
}
function balance(segments) {
  const points = [], moment = [0, 0, 0];
  let volume6 = 0;
  for (const { positions: p, indices: t, name } of segments) {
    if (name.endsWith("_eye")) continue;
    if (name.endsWith("_foot")) {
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
    return cross4(a, b, ground) / Math.hypot(b[0] - a[0], b[1] - a[1]);
  }));
  return { center, hull, margin };
}

// studio/core/body.js
function belly(name, a, b, r, s, bias2, planes = 0) {
  const c = mix2(a, b, 0.5), len2 = length(a, b), D = b.map((x, i) => (x - a[i]) / len2);
  const h = Math.hypot(D[0], D[1]);
  const U = h > 1e-6 ? [D[1] / h, -D[0] / h, 0] : [1, 0, 0];
  const V = [-D[2] * U[1], D[2] * U[0], D[0] * U[1] - D[1] * U[0]];
  const k = Math.min(r, s), half = len2 * 0.5 + k * 0.24, pad = Math.max(r, s) * 1.6;
  return {
    name,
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
  base.push(belly("pelvic_bowl", offset(P, -0.045, 0), mix2(P, W, 0.69), hip * H, 0.058 * bulk * H, 0.12, style.planes * 0.65));
  base.push(belly("abdomen", P, C, waist * H, 0.051 * bulk * H * core, -0.04, style.planes * 0.35));
  base.push(belly("thorax", mix2(W, C, 0.08), mix2(T, N, 0.38), rib * H * core, H * depth * core, 0.1, style.planes * 0.6));
  beam("cervical", T, offset(N, 0.021, 2e-3), 0.034 * p.neck, 0.026 * p.neck);
  if (m.hump) oval("hump", offset(mix2(C, T, 0.68), 0, -0.045 * m.hump), 0.058, 0.083, depth + 0.015 * m.hump);
  if (m.growths) for (let i = 0; i < 5; i++) {
    const q = mix2(C, T, i * 0.22), g2 = m.growths * (1 - i * 0.11);
    beam("dorsal_" + i, offset(q, 0, -depth * 0.55), offset(q, 0.048 * g2, -depth - 0.044 * m.hump - 0.055 * g2), 0.011, 3e-3);
  }
  for (const [side, sign] of sides) {
    let add2 = function(group, origin, insertion, x, z, bias2 = 0, local = bulk) {
      const size = cfg.muscles[group] * local;
      if (!size) return;
      const width = cfg.breadth[group];
      bias2 += cfg.bias[group];
      const radii = [H * x * size * width, H * z * size / width], name = tag + group + "_" + muscles2.length;
      const shape = belly(name, origin, insertion, ...radii, bias2, style.planes);
      shape.blend = Math.min(7e-3 * H * (1 - 0.42 * def), ...radii);
      shape.group = group;
      muscles2.push({ name, side, group, origin, insertion, radii, bias: bias2 });
      anatomy.push(shape);
    };
    const tag = side + "_", at = (q, x = 0, y = 0, z = 0) => shift(q, x * H * sign, y * H, z * H);
    const sh = a[tag + "shoulder"], el = a[tag + "elbow"], wr = a[tag + "wrist"];
    const hp = a[tag + "hip"], kn = a[tag + "knee"], an = a[tag + "ankle"];
    const arm = p.armBulk * (1 + m.asymmetry * sign), leg = p.legBulk;
    const limb = (u, v, k) => (t, x = 0, z = 0) => at(mix2(u, v, t), x * k, 0, z * k);
    const upper = limb(sh, el, arm), fore = limb(el, wr, arm), thigh = limb(hp, kn, leg), shin = limb(kn, an, leg);
    beam(tag + "collar", mix2(C, T, 0.69), sh, 0.045 * bulk, 0.029 * arm);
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
    add2("trapezius", at(N, 9e-3, 6e-3, -0.02), at(sh, -6e-3, 2e-3, -9e-3), 0.018, 0.02, -0.2);
    add2("trapezius", at(blade, -2e-3, 0.027, 0.014), at(mix2(W, C, 0.43), 9e-3, 0, -depth * 0.65), 0.027, 0.018, -0.22);
    add2("neck", at(N, 0.018, 0.02, 0), at(a.sternum, 9e-3, 8e-3, -9e-3), 9e-3, 9e-3, 0, p.neck);
    add2("latissimus", at(sh, -0.014, -0.029, -0.021), at(W, 0.025, -0.03, -0.028), 0.032, 0.023, -0.34);
    const stern = at(C, 6e-3, 3e-3, depth * 1.03);
    add2("pectoral", stern, at(sh, -8e-3, -0.022, 0.032), 0.041, 0.026, -0.32);
    add2("pectoral", at(a.sternum, 7e-3, 3e-3, 8e-3), at(sh, -0.01, -0.011, 0.027), 0.018, 0.015, -0.26);
    for (let i = 0; i < 4; i++) {
      const q = mix2(C, P, 0.169 + 0.17 * i), z = depth * (0.83 - i * 0.23) + 0.052 * bulk * (0.175 + i * 0.23);
      add2("rectus", at(q, 0.015, 0.017, z), at(q, 0.014, -0.017, z), 0.014, 0.0105, 0);
    }
    add2("oblique", at(C, rib * 0.78, -0.014, depth * 0.29), at(P, hip * 0.53, 0.041, 0.039), 0.019, 0.023, 0.12);
    for (let i = 0; i < 3; i++) add2("serratus", at(C, rib * 0.92, 0.031 - i * 0.018, 0.015), at(C, rib * 0.57, -9e-3 - i * 0.018, depth * 0.85), 9e-3, 9e-3);
    add2("deltoid", at(sh, -0.013, 0.026, -2e-3), upper(0.34, 0.023), 0.031, 0.037, -0.26, arm);
    add2("biceps", upper(0.11, 0, 0.011), upper(0.93, -3e-3, 0.018), 0.021, 0.022, 0.16, arm);
    add2("triceps", upper(0.03, -4e-3, -0.014), upper(0.94, 0, -0.016), 0.025, 0.022, -0.14, arm);
    add2("forearm", upper(0.87, 0.014, 3e-3), fore(0.83, 9e-3, 4e-3), 0.015, 0.022, -0.36, arm);
    add2("forearm", fore(0.02, -0.012, 3e-3), fore(0.8, -6e-3, 9e-3), 0.015, 0.02, -0.32, arm);
    add2("gluteus", at(P, hip * 0.42, 0.056, -0.031), thigh(0.23, 2e-3, -0.031), 0.041, 0.034, 0.11, leg);
    add2("quadriceps", thigh(0.03, 0, 0.024), thigh(0.95, 0, 0.025), 0.024, 0.028, -0.12, leg);
    add2("quadriceps", thigh(0.09, 0.024, 2e-3), thigh(0.92, 0.018, 0.014), 0.025, 0.031, -0.12, leg);
    add2("quadriceps", thigh(0.39, -0.017, 0.015), thigh(0.99, -0.021, 0.015), 0.019, 0.024, 0.28, leg);
    add2("hamstrings", thigh(0.08, 0, -0.024), thigh(0.97, 8e-3, -0.017), 0.033, 0.022, -0.1, leg);
    add2("calf", shin(0.055, -8e-3, -0.014), shin(0.73, -6e-3, -0.017), 0.022, 0.027, -0.34, leg);
    add2("calf", shin(0.05, 0.011, -0.011), shin(0.62, 8e-3, -0.016), 0.02, 0.024, -0.22, leg);
    add2("calf", shin(0.08, 0.013, 8e-3), shin(0.89, 8e-3, 0.01), 0.016, 0.016, -0.32, leg);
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

// studio/core-worker.js
self.onmessage = ({ data }) => {
  try {
    const model = generate(data), buffers = [];
    for (const s of model.segments) {
      s.positions = new Float32Array(s.positions);
      s.indices = new Uint32Array(s.indices);
      delete s.uv;
      buffers.push(s.positions.buffer, s.indices.buffer);
    }
    self.postMessage({ model }, buffers);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
