# Astra Engine Gen 1 — technology source snapshot

Source: rinatrakhimgulov-bit/Game @ f2839a38e6ed87dbca1e7bd538d1909778056c23

Contains the unchanged graphics engine (Three.js integration), Content Factory v1, Creature Factory v2, procedural geometry, rigs, motion, QA, import and fitting scripts, 3D assets, lab client, package manifests, CI workflows, and technical documentation. This is a compact **source backup**, not a separately validated portable SDK or an installable game.

Excluded: original R12 HTML compressed parts, legacy 2D image assets (astra/assets/legacy/), old game and lab directories, documentation screenshots and video. The existing R12 client and build scripts still reference legacy assets. For the original build and full factory verification, restore excluded files from the exact source revision; the original restore_r12.py requires the three R12 parts. Do not expect npm run build or CI to pass from this reduced snapshot alone. The original source includes all required tracked assets. External dependencies must be installed as documented. The workflows target the original development branch and are preserved as reference, not enabled for this archive branch.

Full source: https://github.com/rinatrakhimgulov-bit/Game/archive/f2839a38e6ed87dbca1e7bd538d1909778056c23.zip

Factory v2 example output (separate): https://github.com/rinatrakhimgulov-bit/Game/archive/refs/tags/factory-5542c8d96dc1659f6903198a8f0cbd039940388c.zip

Read AI_CONTENT_FACTORY.md, AI_CREATURE_FACTORY.md, and ASSET_GUIDE.md. License notices and credits remain in astra/tools/credits and other source files. No changes to the game or production code were made by the snapshot operation.
