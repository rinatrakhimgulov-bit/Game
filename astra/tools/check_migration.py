"""Round-trip a draft and require failure before any writes for bad jobs."""

from pathlib import Path
import tempfile, json, subprocess

r = json.loads(Path("../docs/astra/designer/veteran.json").read_text())
a = dict(id="sentinel", brief="Костная маска снята, отростки убраны.", project=r)
b = dict(id="raider", brief="Проверка отклонения дубликата.", project=r)
with tempfile.TemporaryDirectory() as work:

    def attempt(rows, name, ok):
        dest = Path(work) / name
        path = Path(work) / "input.json"
        path.write_text(json.dumps(rows))
        p = subprocess.run(
            ["node", "tools/migration.mjs", "--drafts", path, dest], capture_output=True, text=True
        )
        print(name, p.returncode)
        if ok:
            assert p.returncode == 0 and json.loads((dest / "sentinel.json").read_text()) == r
        else:
            assert p.returncode != 0 and not dest.exists()
            assert "AssertionError" in p.stderr

    attempt([a], "positive", True)
    attempt([a, b], "duplicate", False)
    attempt([dict(a, brief="")], "missing-brief", False)
    attempt([dict(b, id="not_an_enemy")], "invalid", False)
