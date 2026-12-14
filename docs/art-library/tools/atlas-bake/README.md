# Atlas bake lab / R4 experiment 01

Local CPU tool, independent of production. Requires numpy, scipy, Pillow. Run `python test_bake.py /path/to/mutant.glb` using the owner's supplied Claude archive. Generates maps and reports. The 2K repeated test may require a longer execution budget. See report.json for actual completed results. No Claude binary or source textures are copied here.

The input must already have a non-overlapping glTF UV layout (v down). Conflicts are sampled at texels, using a 2 mm spatial difference threshold. Adds 8 texels of nearest valid padding. Albedo and roughness only. No normal/tangent map, no new UV layout, no renderer validation. Spatial paint evaluated per covered texel, not vertex. Hashes refer to concatenated raw arrays, not WebP files. Integration into the creature pipeline and comparison in the renderer remain open. Local pip could not install xatlas; no new dependencies added to the main factory.

Method references: Claude lab3d pipeline/tex.py and build.py supplied by owner, independently implemented. No external model or image assets committed.
