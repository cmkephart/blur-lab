# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["kokoro-onnx>=0.4", "soundfile"]
# ///
"""Render the intro narration to audio files with Kokoro, a local neural text-to-speech model.

Reads the `.intro-line` paragraphs from demo/index.html (the single source of the wording), and
writes demo/audio/narration-<n>.mp3 plus demo/audio/narration.json. The page plays these in
order. The manifest stores each line's text, so if the wording in index.html changes and this
script isn't rerun, the page skips the stale clip for that line instead of saying the old words.

Run from the repo root (uv installs the dependencies into a throwaway environment):
    uv run tools/make_narration.py                    # default voice
    uv run tools/make_narration.py --voice am_michael # another voice
    uv run tools/make_narration.py --samples          # line 1 in several voices, to compare

Needs ffmpeg on the PATH. The model (~350 MB, Apache-2.0) is downloaded once to
~/.cache/blur-lab-tts. Everything runs locally; no text is sent anywhere.
"""
import argparse, json, re, shutil, subprocess, sys, tempfile, urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML = ROOT / "demo" / "index.html"
OUT = ROOT / "demo" / "audio"
CACHE = Path.home() / ".cache" / "blur-lab-tts"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
MODEL_FILES = ["kokoro-v1.0.onnx", "voices-v1.0.bin"]

# Spoken forms for things a TTS model reads badly. Only the audio changes; the page text doesn't.
SAY_AS = {
    "AR/VR": "AR VR",      # otherwise "A-R slash V-R"
    "’": "'",         # curly apostrophe
}
SAMPLE_VOICES = ["af_heart", "af_bella", "af_nicole", "am_michael", "am_fenrir", "bf_emma", "bm_george"]


class LineParser(HTMLParser):
    """Collects the text of every <p class="... intro-line ...">, in document order."""
    def __init__(self):
        super().__init__(); self.lines, self.depth = [], 0
    def handle_starttag(self, tag, attrs):
        if self.depth: self.depth += 1; return
        if tag == "p" and "intro-line" in (dict(attrs).get("class") or "").split():
            self.depth = 1; self.lines.append("")
    def handle_endtag(self, tag):
        if self.depth: self.depth -= 1
    def handle_data(self, data):
        if self.depth: self.lines[-1] += data


def norm(s):  # must match the page's normalization in intro.js
    return re.sub(r"\s+", " ", s).strip()


def ensure_model():
    CACHE.mkdir(parents=True, exist_ok=True)
    for f in MODEL_FILES:
        p = CACHE / f
        if not p.exists():
            print(f"downloading {f} …", file=sys.stderr)
            urllib.request.urlretrieve(MODEL_URL + f, p)
    from kokoro_onnx import Kokoro
    return Kokoro(str(CACHE / MODEL_FILES[0]), str(CACHE / MODEL_FILES[1]))


def render(kokoro, text, voice, speed, dest):
    import soundfile as sf
    spoken = text
    for a, b in SAY_AS.items(): spoken = spoken.replace(a, b)
    samples, rate = kokoro.create(spoken, voice=voice, speed=speed, lang="en-us")
    with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
        sf.write(wav.name, samples, rate)
        # mono 64 kb/s MP3, with a little silence trimmed from the start and end
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav.name, "-af",
                        "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-50dB,areverse",
                        "-ac", "1", "-codec:a", "libmp3lame", "-b:a", "64k", str(dest)], check=True)
    return len(samples) / rate


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--voice", default="af_heart", help="Kokoro voice (default af_heart)")
    ap.add_argument("--speed", type=float, default=1.0, help="speaking rate (default 1.0)")
    ap.add_argument("--samples", action="store_true", help="render line 1 in several voices to tools/voice-samples/ (not published)")
    args = ap.parse_args()
    if not shutil.which("ffmpeg"): sys.exit("ffmpeg is required (brew install ffmpeg)")

    parser = LineParser(); parser.feed(HTML.read_text(encoding="utf-8"))
    lines = [norm(l) for l in parser.lines]
    if not lines: sys.exit(f"no .intro-line paragraphs found in {HTML}")
    kokoro = ensure_model()

    if args.samples:
        d = ROOT / "tools" / "voice-samples"; d.mkdir(parents=True, exist_ok=True)
        for v in SAMPLE_VOICES:
            render(kokoro, lines[0], v, args.speed, d / f"{v}.mp3"); print(f"wrote {d / (v + '.mp3')}")
        return

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob("narration-*.mp3"): old.unlink()
    manifest = {"model": "Kokoro-82M v1.0", "voice": args.voice, "speed": args.speed, "lines": []}
    for i, text in enumerate(lines, 1):
        name = f"narration-{i}.mp3"
        secs = render(kokoro, text, args.voice, args.speed, OUT / name)
        manifest["lines"].append({"file": name, "text": text, "seconds": round(secs, 2)})
        print(f"{name}  {secs:4.1f} s  {text[:60]}")
    (OUT / "narration.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT / 'narration.json'}")


if __name__ == "__main__":
    main()
