from pathlib import Path
import sys
a=Path(sys.argv[1]).read_text()
assert 'namespace IskazhenieReadyDuel' in a,'Not isolated from the existing duel'
assert 'Iskazhenie/Play Ready Survivor Duel R3' in a,'Menu may run the old updater'
assert 'EditorSceneManager.OpenScene(ReadyScene,OpenSceneMode.Single)' in a
assert 'File.Replace' not in a and 'DuelPreview.cs' not in a,'Launch still rewrites the existing project'
assert 'app.hero=Spawn(original,"Survivor",out var heroRoot);' in a
assert 'SaveScene(scene,ReadyScene)' in a
print('PASS: standalone duel scene only; unique menu, no installer, no script replacement')
