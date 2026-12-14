"""Build the static, multi-file R12 DEV client. No archive or inline assets."""

from pathlib import Path
import re
import shutil
import subprocess
import sys

here = Path(__file__).resolve().parent
dist = here / "dist"
if sys.argv[1:]:
    raise SystemExit("Use npm run build. Standalone HTML export was retired.")
subprocess.run([sys.executable, "validate.py"], cwd=here, check=True)
dist.mkdir(exist_ok=True)
# dist is generated. A fresh asset tree avoids retaining previous versions.
if (dist / "assets").is_dir():
    shutil.rmtree(dist / "assets")
for path in (here / "r12").iterdir():
    if path.is_file():
        shutil.copyfile(path, dist / path.name)
shutil.copyfile(here / "src/astra.css", dist / "astra.css")
shutil.copyfile(here / "node_modules/three/LICENSE", dist / "three-LICENSE.txt")
subprocess.run(
    [
        here / "node_modules/.bin/esbuild",
        "src/astra.js",
        "--bundle",
        "--minify",
        "--target=es2020",
        "--outfile=dist/astra.js",
    ],
    cwd=here,
    check=True,
)
for file in (here / "labs").iterdir():
    if file.suffix in (".html", ".css", ".js"):
        shutil.copyfile(file, dist / file.name)
# Reuse the exact R12 rules, AI, timing and stats with no persistent profile.
raw = (here / "r12/game.js").read_text()
core = raw[raw.index("modules.combat=(()=>{") : raw.index("modules.activity=(()=>{")]
(dist / "lab-core.js").write_text(
    '"use strict";(()=>{const modules=Object.create(null),DEVELOPER_BUILD=true;\n'
    + core
    + "\nwindow.LabR12=modules;})();"
)
# Copy only runtime dependencies, not raw art, test captures or DCC work files.
paths = {
    "assets/equipment/motion_report.json",
    "assets/equipment/patterns.json",
    "assets/equipment/fit_report.json",
}
for file in dist.iterdir():
    if file.suffix in (".css", ".html", ".js"):
        text = file.read_text()
        # Three.js includes two tiny codec probes for WebP and AVIF.
        if re.search(r"data:[^,\s]{1,60};base64,[A-Za-z0-9+/=]{512}", text):
            raise ValueError(f"Inline media in {file.name}")
        paths.update(re.findall(r"assets/[a-z_]+/[\w.-]+\.(?:png|webp|jpg|jpeg|svg|glb)", text))
for name in paths:
    (dist / name).parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(here / name, dist / name)
print(f'{dist}: {len(paths)} linked assets, {(dist / "index.html").stat().st_size} bytes of HTML')
