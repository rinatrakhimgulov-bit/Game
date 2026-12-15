# Astra U1 — integration and storage policy

Owner instruction, 2026-12-15. Applies to our developments and Astra only. Do not modify or import Claude branches. Do not change the game client during engine work.

## One cumulative engine

- GitHub branch `astra/engine-unified` is the authoritative cumulative engine source, including individual reusable modules, their inputs, dependencies, recipes, entry points and tests.
- Work on one module at a time. Before moving to the next development stage, commit the module to U1 and connect its usable entry point to the existing workshop, API or engine menu. Merely storing files or making a separate laboratory does not count as integration.
- Do not require exhaustive diagnostics or artistic acceptance before preserving and integrating an implementation. Label unverified and rejected experiments accurately; make unverified alternatives selectable or callable in the same engine, without silently replacing a working default or installing unapproved assets into the game.
- Perform a minimal import/build/entry-point check when possible. Keep unresolved issues and missing dependencies recorded in the same repository. If a module cannot run yet, preserve it and the exact blocker in U1, and do not claim that it works.
- Never delete historical implementations or source assets during reconciliation. Use Git history for reversibility.

## Two release states, one source

- Each U1 push creates an independent cumulative source snapshot before or alongside diagnostics. The snapshot is explicitly UNVERIFIED until its own tests have completed. A diagnostic failure must not prevent source preservation.
- Diagnostics remain intact. The verified browser publication and verified source release still require all existing mandatory CI jobs to pass. Do not mark experimental checks as successful if they failed.
- Google Drive /Game/Актуальная версия contains complete, commit-addressed engine copies, not unique source modules. At each completed integration stage, transfer the cumulative source snapshot there, together with the built workspace when available, manifest, status and checksums. For incomplete tests, label the snapshot unverified and retain the last verified copy unchanged. After verification, archive the verified version. Verify transfer and do not delete the previous recovery point.
- Drive transfer is performed explicitly during the working session; CI alone does not write to Drive. Report a transfer blocker instead of claiming synchronization.

## Recovery anchor

Last confirmed verified U1 before this policy: d29a14bb82798012589a695a35b8cf5b8e84a28b.
CI: https://github.com/rinatrakhimgulov-bit/Game/actions/runs/49506646217
Drive: https://drive.google.com/drive/folders/1Y2irgxpIS8AzgibHi4g19K2bAE7i8TKQ

Historical archive reconciliation remains open. Do not claim all historical work has been recovered until verified.
