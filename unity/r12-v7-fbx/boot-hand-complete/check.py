from pathlib import Path
import re,sys
v=Path(sys.argv[1]).read_text()
assert 'InstallBootAndHandComplete' in v,'Only an incremental installer was supplied'
assert 'Apply Boot and Hand Complete' in v
assert len(set(re.findall(r'"([0-9a-f]{64})"',v)))>=16,'Released base hashes are missing'
assert 'EditorGUIUtility.systemCopyBuffer=before;' in v,'Unrecognized local edit cannot be diagnosed'
assert 'File.Replace(staged,target,null);' in v and 'before-boot-hand-complete-' in v
assert 'BakeRightBoot.Build();' in v
print('PASS: cumulative installer, strict source detection, per-version backup, boot variant generation')
