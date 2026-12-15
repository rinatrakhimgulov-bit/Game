# Astra — Drive reconciliation / 2026-12-15

Audit baseline: a5494a946ccf8fc610cac75c8f154a745c7663ef (engine-unified). This is an inventory and integration backlog, not a declaration that all tools work.

## Storage
- Drive Game/Рабочие материалы: 37 top-level files and S5.3 subfolder; preserve all source/research packages.
- Drive Game/Актуальная версия: S5.2 multipart backup + manifest.
- Drive Game/Точка восстановления: S5.1, S4.1, S3, S2, S1.1, M9, I1, R12 multipart backups + other archives.
- Drive Game/ИСКАЖЕНИЕ — игровая сборка: R12 S4.1 client. Keep separate from tool engine.
- S5.3 source/dev/models archives and SHA256SUMS: https://drive.google.com/drive/folders/1GvQfiegieVopPgrngHHmuJncR1Feh1K1
- Working materials: https://drive.google.com/drive/folders/1BrO6gCCnDbivym2cdH8etSFDIz5XjbYJ
- Recovery: https://drive.google.com/drive/folders/1fj0OyDn1N9JzGtzTIuboFKZzFm-L58AP

## Verified byte-for-byte Git blob matches
Drive M2 and E1 archives passed ZIP CRC; the following source files match unified branch:
- factory/creatures/module_fusion.py b3f820d8e1bc881336a20f1257f18269d6e7f2df
- factory/creatures/seam_finish.py e7390c4f63d4f569a6c2ef54bbf1c968761d692f
- factory/tests/module_fusion.py 702b93ef75e7495acab35820b18fac6a03d2ef49
- factory/external_glb.py 0d6b5d7b674f091f1a96b1f971587eb7207e03aa
- factory/tests/external_glb.py beb3e720c3bfd8da88169eabe5d27bcd465e9bfb

## Open reconciliation
- M10.1 archive CRC passed: https://drive.google.com/file/d/1PMdTm6m-l9ONE0G5sVOw5AMlDzzRtRRr/view?usp=drivesdk. factory/creatures/reference_torso.py (377794e8b1fc2319df70dd5b697b715c599f947e), factory/creatures/torso_retarget.py (ad7ad1fc84f57c102ece59ae60e6a8bedf8ae85f), factory/tests/torso_retarget.py (667be167479c2545af25708eedc716d00bcaaae1) not found at original paths in baseline. Check replacements, then restore missing reusable capability and integrate with tests. M10 original archive also pending.
- UV Gate prototype CRC passed: https://drive.google.com/file/d/1M9w28Ctpmrjr9NITB_hC65CINAS8pm80/view?usp=drivesdk. uv_gate.py (84e89d30d69dd5ea41231ce467fbd6df70d03856) not found at root, factory/, or factory/creatures/. Check equivalent functionality before restoring; test_uv_gate.py (65153090fcd872e63004676c2d57882c4f235c2f).
- R4.3 checkpoint CRC passed: unique_atlas.py exists but different Git blob (archive 9ce18ebb27c45d4417b3164748aa6bc1b5c1ebb7; unified d373553daa5991c57d593961e403339151efae2e). Compare semantics, never overwrite newer code blindly. M2 build.py also differs.
- S5.3 4b2aa8a, M9 273a55a, S4.2.3 and S5.2 UV repair are ancestors of unified branch; verify current live entry points and tests separately. Backup branches S5.2/S5.1/S4.1/S3/S2/S1.1/M9/I1 differ on their side only by backup workflows in Git comparisons.
- Claude S6.2 branches, remaining Drive research packages (M3–M8, H1, R4/R5, S1–S5.3), all archive assets, and ChatGPT Library references still need content-level reconciliation. Rejected experiments remain archived, not automatically enabled.
- Full archive checksums, current tool accessibility, and unified CI pass not yet established. No archives deleted or changed.

## Integration rule
A reusable tool is complete only when: source and provenance preserved; dependencies and interface documented; available from unified engine or its supported build pipeline; module tests and shared integration regression pass; backup/restore point recorded. Keep failed experiments separately; retain original artifacts until successful reconciliation. Treat this checklist as open until evidence exists, not as release certification.

## Follow-up audit — Astra and own work only (2026-12-15)

Scope: do not modify or import Claude branches. Baseline fa6b0cd4c2db1ca8b684eb003ac63b64e15bb159. The frozen inventory contains 63 Astra branches. Existing integrated S6.2 work predates this scope; it is not changed by this audit.

- CRC checks passed for 5 additional Drive archives (M3, M4, M5, M6, M8).
- Exact Git blob matches in the unified engine:
  - M3 test articulated_hand.py b58a2660a3d1a3f9e25c39a66815044c3d07e8d5; job scavenger_hands.json b2f2e54e2d9c7fd07214ed2c6cfc56b7a15e1082.
  - M5 articulated_hand.py 83af8317fb48bfaac7424f1e766ef464cd3d1a32 (newer than M3); grip_fit.py d7e58a6298e29ba2e8db856d091e34b01ad9c695; test b08012d0a71d2afc1c8dacadc0ffea7f7fd2013a.
  - M4 grip_diagnostics.py 3531801973db1e026aeb8a0f94bec95d2b5fd023; test 0866828e3d6dc844f9c58286af6f3c9bd6400bce.
  - M6 grip_opposition.py 63d95a920031c9403728db781176b840b6f3c227; test eb5449c65bac36e2561ae6c41b3ac22ba7278d6c.
  - M8 head_neck.py d18c2eb7af451210ab99e66152b69e288099670c; test b6a244490e79e8ec47f6d9574dd886694b6bf0de.
- M3/M5 common anatomy, motion, schema have newer blobs; do not overwrite. Historical source and archives remain preserved.
- UV Gate source and tests now present byte-for-byte, factory/uv_gate.py and factory/test_uv_gate.py. Existing CI runs standalone gate.
- R4.3 commit 02b6eb4951c46b519d035bc2449f2eac2d4fce95 is an ancestor of unified HEAD. Restored its synthetic regression in factory/tests/uv_repair.py, targeting current production code.
- Added separate mandatory archive-tool CI job for M2, E1, M3, M4, M5, M6, M8 and R4.3. Preview publication requires that job to pass. Actual run outcome pending; these tests check tool contracts, not artistic acceptance.
- M10.1 README/test report explicitly says 0/14 numerical acceptance, 62 poses per comparison, up to 240.35 mm head shift; do not install as production. Keep complete source archive with original assets and report in Drive and retain its link above for future research; M9 remains current. Not all archive bytes have been imported into Git.
- Remaining Drive archives and all functional entry points still require content-level verification. No source assets or older backup branches removed.

## Consolidation performed after inventory
- UV Gate source and ten tests restored to factory/uv_gate.py and factory/test_uv_gate.py; exact archive Git blob hashes verified. Factory CI runs the independent validator tests. It is not forced into the active atlas selection algorithm yet.
- S6.2 reference-fitting UI and procedural garment/rigid-weight generator integrated into the unified workshop/factory. Existing character assets, previous reference tab, and game client remain unchanged. S6.2 source recipe kept as optional factory/recipes/s62-modules.json. CPU/browser/factory CI hooks installed; full regression remains pending. See docs/S62_TOOL_INTEGRATION.md.
- M10/M10.1 research source and reproduction harness recovered at original factory paths. Original study rejected all 14 candidates; preserved for future research, not installed into production anatomy. See docs/M10_RECOVERY.md.
- Remaining archive content reconciliation (especially M3–M8, H1, R4/R5) is open. Do not equate history inclusion with live tool availability. Keep Drive copies intact.

## Drive reconciliation — M7, H1, R4/R5, S4.2, S5.2 (2026-12-15)
Baseline 9a6fd266e5d4cce646273fd8079a9f2bb7004211. Latest baseline CI run 49503104657 passed all five jobs before this recovery.
- Ten additional archives opened and CRC-checked: M7, H1.1, H1 anatomy audit, R4 atlas test, R5 normal atlas test, S4.2, S4.2.1, S4.2.2, S4.2.3 and S5.2. No originals modified.
- M7 reference_head.py and its test match Drive exactly (e2bf78f5b606cd0546ec0ce1e7074804d06d4bfb and d8f76135e13d5a598d2124864a181c76cf7ec55e). Added its existing test to unified CI.
- H1.1 blender_fit.py matches Drive (25a3fd578bcd03d77f25bd7ee61cda0bc268e510). Original report: 132 poses each, no accepted shirt correction (0/16); preserve offline diagnostic, do not install rejected meshes.
- R4/R5 production functionality is present in creatures/unique_atlas.py and creatures/normal_atlas.py; prototypes are not identical source revisions. Added deterministic small-fixture regression for raster coverage, overlaps, mirrored tangent basis, and normal map coverage. The historical R5 2048px report has zero conflicts, 1,434,029 covered texels, runtimeVisualVerified=false; not evidence of present-day visual quality.
- S5.2 UV repair and test match archive exactly (3c924a8400b416f951052c7a43ec3f782851f294 and 4b0d1680b8d34a118661c72309db0cb47fca9502); spatial material source differs, so preserve newer U1 code. Runtime S5.2 fixture recheck remains open.
- Recovered seven missing S4.2–S4.2.3 Python tools at their intended factory paths, plus independent H1 anatomy audit at factory/humans/audit_body_archive.py. All eight Git blobs match the original archive bytes exactly; all parsed as Python. Source manifest docs/ASTRA_RECOVERED_RESEARCH.json and backup https://drive.google.com/file/d/15tyvm5DgNWfssuAfccLB2OdH3Qo189No/view. Mandatory CI preservation check validates hashes and syntax.
- S4.2 remains frozen per owner decision; no accepted grasp, no rejected meshes installed, no active runtime change. Historical recipes require source-path rebinding and compatibility testing; H1 original independent audit has historical Game-M9 root. The recovered tools are source-preserved, not certified executable on U1. Original archives retain inputs/reports.
- No Claude branch read or modified for this follow-up. No new development branch.
- Remaining S1–S5.1 and other full backup content reconciliation is open. Do not equate source preservation, numerical tests, and visually approved production functionality.

## U1 native research integration
- Restored files now have one common workshop launcher: python factory/workshop.py research list. All eight entrypoints are registered and included in the unified source archive. Browser engine distribution includes the native tools index and manifest, with explicit local Python instructions; it does not pretend to execute VTK in Safari.
- Human recipe staging uses the archived S4.2 socket seeds, current asset paths, and explicit fresh output. H1 adapter rebinds the historic repository root without mutating the preserved original source. Both are research only, no automatic installation.
- New mandatory CI checks the actual CLI imports via --help for all eight tools, plus native recipe preparation on installed U1 assets. These are entrypoint tests, not evidence that the full historical solvers produce accepted models. Full numerical and visual trials remain open. No Claude branches touched.
