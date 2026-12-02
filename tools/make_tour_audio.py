"""Re-record the voice of the Fix A and Fix B guided tours (demo/audio/tour/*.mp3) from demo/js/tour-lines.js.

Uses Kokoro-82M (Apache-2.0) through kokoro-onnx, voice af_heart. Run it after editing a line:

  python -m venv .venv && .venv/Scripts/pip install kokoro-onnx soundfile     (macOS/Linux: .venv/bin/pip)
  download kokoro-v1.0.onnx and voices-v1.0.bin from
    https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
  .venv/Scripts/python tools/make_tour_audio.py kokoro-v1.0.onnx voices-v1.0.bin [line ids...]

With no line ids it records every line. Needs node (to read tour-lines.js) and ffmpeg on PATH.
"""
import json, pathlib, subprocess, sys
import soundfile as sf
from kokoro_onnx import Kokoro

root = pathlib.Path(__file__).resolve().parent.parent
lines_js = (root / "demo/js/tour-lines.js").as_uri()
out = root / "demo/audio/tour"
model, voices, *only = sys.argv[1:]

dump = "const m = await import(process.argv[1]); process.stdout.write(JSON.stringify(m.LINES))"
lines = json.loads(subprocess.run(["node", "--input-type=module", "-e", dump, lines_js], capture_output=True, check=True, text=True, encoding="utf-8").stdout)
kokoro = Kokoro(model, voices)
for key, line in lines.items():
    if only and key not in only:
        continue
    samples, rate = kokoro.create(line.get("say") or line["text"], voice="af_heart", speed=1.0, lang="en-us")
    wav = out / f"{key}.wav"
    sf.write(wav, samples, rate)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", str(out / f"{key}.mp3")], check=True)
    wav.unlink()
    print(f"{key:12s} {len(samples) / rate:5.1f} s")
