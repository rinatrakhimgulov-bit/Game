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
