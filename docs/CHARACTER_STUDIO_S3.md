# Character Studio S3 — optional pose-space corrective shapes

Base S2 ce19116c8b30b6a46b344a5b3c1186eac38f9e81. Additive authoring and runtime capability. No replacement of existing characters.

## Production command

```sh
python factory/studio_corrective.py recipe.json --out factory/out-corrective
```

Recipe fields: family (human or creature), source (male/female for humans; native GLB path for creatures), part (Body or native part name), joint (native bone name), axis (unit rotation axis in bind-local frame), angle (calibration in degrees), radius (meters from joint), maxMoveMm (bounded pre-skin displacement).

Example (axis is illustrative; inspect actual joint and clip before use):
```json
{"family":"human","source":"male","part":"Body","joint":"lowerarm_r",
 "axis":[0,0,1],"angle":75,"radius":0.13,"maxMoveMm":12}
```

The solver compares ordinary linear blend skinning against a normalized rigid dual-quaternion blend for an isolated joint rotation and its descendants. Since all descendant transforms share the same pivot in this isolated test, the dual-quaternion reference reduces to normalized quaternion blending about that pivot. This is not a full skeleton DQS implementation. It solves the inverse linear skin transform to derive a bounded pre-skin position correction, derives welded normal deltas, and tests several strengths over intermediate and beyond-calibration angles. It rejects candidates with new collapsed triangles or increased average logarithmic area distortion beyond the declared small tolerance, and requires reference improvement. No guarantee of physical muscle behavior or global collision-free deformation.

Outputs model.glb, recipe.json, report.json. The original GLB payload is preserved, with standard glTF position/normal morph target accessors appended. Opt-in node extras specify local joint, rotation axis, calibration angle (radians), cone cosine and target index. Original UVs, weights, bind hierarchy and other meshes are untouched.

The optional runtime helper evaluates these targets after AnimationMixer updates, including blended poses; ordinary models without metadata remain unchanged. The driver accepts rotations within a direction cone and squares normalized angle activation. This does not alter source animation files. It is not a shader rewrite or Blender modifier runtime dependency. Runtime uses Three.js's normal glTF morph and skin path. Current driver bindings are gathered once for the base model; dynamically attached equipment is not covered.

## Validation

```sh
python factory/tests/studio_corrective.py s3-output
```

Tests load actual exported GLB through Three.js GLTFLoader, compare getVertexPosition against independently evaluated isolated-joint deformation, check UV seam positions, activation at zero and reversed rotations, and sample existing clip activation. CPU parity is not GPU visual parity. Existing production characters are not modified; outputs are staged, not game-ready. Clothing, full multi-joint deformation, full animated collision and artist review remain required before an asset is accepted. Do not equate reference RMS reduction with visual quality.

The underlying dual-quaternion blending concept is standard computer graphics (Kavan et al., Skinning with Dual Quaternions, 2007). The implementation here uses NumPy/SciPy and existing Three.js/glTF support, not a copied proprietary engine.
