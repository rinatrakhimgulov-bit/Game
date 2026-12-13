from pathlib import Path
import gzip, hashlib

root = Path(__file__).resolve().parent
parts = [root / f"R12.html.gz.part{i:02d}" for i in range(1, 4)]
missing = [p.name for p in parts if not p.is_file()]
if missing:
    raise SystemExit("Missing upload(s): " + ", ".join(missing))
data = gzip.decompress(b"".join(p.read_bytes() for p in parts))
expected = "cbec8917ecbcbea03f5237958eafa17c6b35a2420cd30d78b5af39877140625f"
if len(data) != 78074643 or hashlib.sha256(data).hexdigest() != expected:
    raise SystemExit("R12 integrity check failed; no file written")
out = root / "r12" / "index.html"
out.parent.mkdir(exist_ok=True)
out.write_bytes(data)
print(f"Verified exact R12: {out} ({len(data)} bytes)")
