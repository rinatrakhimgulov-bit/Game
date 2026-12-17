"""Local NEO Image-to-3D service. Requires upstream TripoSR environment."""
import os, sys, tempfile, subprocess, threading, struct
from pathlib import Path
from flask import Flask, request, send_file, jsonify, send_from_directory
from PIL import Image

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024
ROOT = Path(os.environ.get("TRIPOSR_ROOT", "TripoSR")).resolve()
LOCK = threading.Lock()
DIST = Path(__file__).resolve().parents[2] / 'astra' / 'dist-engine'

@app.get('/<path:asset>')
def engine_asset(asset):
    return send_from_directory(DIST, asset)

@app.get("/health")
def health():
    return jsonify(backend="TripoSR", installed=(ROOT / "run.py").is_file())

@app.post("/generate")
def generate():
    if not (ROOT / "run.py").is_file():
        return jsonify(error="TripoSR not installed"), 503
    upload = request.files.get("image")
    if upload is None:
        return jsonify(error="image required"), 400
    if not LOCK.acquire(blocking=False):
        return jsonify(error="GPU busy"), 429
    try:
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            try:
                with Image.open(upload.stream) as im:
                    if im.width * im.height > 16000000:
                        return jsonify(error="image too large"), 400
                    im.convert("RGBA").save(p / "input.png")
            except (OSError, ValueError):
                return jsonify(error="invalid image"), 400
            cmd = [sys.executable, str(ROOT / "run.py"), str(p / "input.png"),
                   "--output-dir", str(p / "output"), "--model-save-format", "glb"]
            subprocess.run(cmd, cwd=ROOT, check=True, timeout=1800)
            data = (p / "output/0/mesh.glb").read_bytes()
            if len(data) < 20 or data[:4] != b"glTF" or struct.unpack_from("<II", data, 4) != (2, len(data)):
                return jsonify(error="invalid GLB"), 502
            import io
            return send_file(io.BytesIO(data), mimetype="model/gltf-binary",
                             as_attachment=True, download_name="neo-generated.glb")
    except (OSError, subprocess.SubprocessError):
        return jsonify(error="TripoSR inference failed; inspect server log"), 502
    finally:
        LOCK.release()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8765, debug=False)
