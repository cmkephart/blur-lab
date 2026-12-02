# Guided tour voice

One MP3 per line of the Fix A and Fix B guided tours, plus Fix A's manual walk-through narration (`walk*`). The file names are the line ids in `demo/js/tour-lines.js`, which also holds each line's caption or panel text. Fix A has 42 lines (about 3.7 minutes, 1.9 MB). Fix B adds 21 tour lines (ids starting with `b`, about 2.6 minutes, 1.3 MB) and 6 walk-through lines (`walkB*`, about 1.6 minutes), and shares Fix A's lines for catching a moment, the pose confidence and the outro.

- **Voice:** Kokoro-82M (https://huggingface.co/hexgrad/Kokoro-82M, Apache-2.0), voice `af_heart`, run through kokoro-onnx (https://github.com/thewh1teagle/kokoro-onnx, MIT). The lines are recorded once, so the voice is the same in every browser and works offline.
- **Format:** mono MP3, 64 kbps, which plays in every current browser.
- **If a file is missing or won't play,** the tour falls back to the browser's own voice, then to captions only.

**After editing a line in `tour-lines.js`, re-record it** with `tools/make_tour_audio.py` (setup steps are at the top of that file):

```
python tools/make_tour_audio.py kokoro-v1.0.onnx voices-v1.0.bin s2b
```

Leave off the line ids to re-record every line.
