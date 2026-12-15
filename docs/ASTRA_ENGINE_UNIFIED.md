# ASTRA Engine Unified U1
Decision from owner: all tool work belongs in one cumulative engine, without content production or rewriting the existing game. This branch is the integration candidate and new development base after compatibility checks. All original branches and exact historical commits are retained.

## Integrated source families
- A4 foundation (includes A1/A2/A3): procedural anatomy, continuous mesh, appendages, head, CSG, recipes and static export.
- Original S1–S6 character/native sculpt and material tools, UV/atlas repairs, creature and human factories, R12 runtime; old environment A1–A12, C1–C5, M1–M5, I1/I2 were already ancestors.
- I3 polygon layers/depth; ME1/ME2 motion runtime and audit tools; A12 persistent review startup; H1 Blender fitting; W1 recipe-driven Python production/cache; M9 audit evidence.
- R1 replay/CPU profiling is present, opt-in and experimental. Its original screenshot-restore regression failed; the separate experimental job reports results without calling it a validated release feature.
- ME2.2–ME2.6 candidate motion-path experiments and negative research results are retained as source, tests and docs, **not enabled** in runtime.
- Resolve Python studio name collision via package studio/native.py and compatibility CLI. Preserve both sculpt and W1 production hooks in creature compiler.
- Claude branches and the game branch are untouched; unreviewed Claude changes are not silently merged.

## One build and API
From root: `python3 restore_r12.py`, `npm ci --prefix astra`, `npm run engine --prefix astra`. Output `astra/dist-engine/`, start `engine.html` on HTTP. Existing DEV runtime, S6 concept tools and A1–A4 authoring tools share a distribution. `authoring.js` is a common ES module; from a runtime laboratory `await Astra.lab.loadAuthoring()` exposes the same authoring API without loading it in normal gameplay. Source-level integration does not make static A1–A4 models automatically rigged or interoperable with every legacy asset. Native W1, S1 and H1 are CLI tools; their original inputs and dependencies remain.
All branch heads are pinned in ASTRA_ENGINE_BRANCHES.json. CI verifies ancestor coverage, no game-content edits, combined build, CPU geometry regressions, representative real browser regressions and factory compatibility; only verified build can publish. No performance or artistic acceptance claim. Source archive includes full Git tree; original Git history is still in repository.

## Development rule
Branch from the unified engine, add a reusable tool, test it individually and against the cumulative engine, integrate on success. Keep rejected hypotheses available but off by default. Never remove a tested technology silently.
