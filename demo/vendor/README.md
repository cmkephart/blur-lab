# Vendored files

Copies of the third-party files the demo used to load from CDNs, so it runs with no internet connection (for example on a presentation laptop with no wifi).

| Files | Source | License |
|---|---|---|
| `mediapipe/vision_bundle.mjs`, `mediapipe/wasm/*` | npm package `@mediapipe/tasks-vision@0.10.14` (`npm pack @mediapipe/tasks-vision@0.10.14`) | Apache-2.0, see `mediapipe/LICENSE` |
| `mediapipe/pose_landmarker_lite.task` | https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task | Apache-2.0 (MediaPipe model) |
| `fonts/archivo-latin.woff2`, `fonts/archivo-latin-ext.woff2` | Google Fonts, Archivo v25 (variable: weight 400–800, width 75–100%) | SIL Open Font License 1.1, see `fonts/OFL.txt` |
| `bootstrap-icons/LICENSE`, for the 12 button icons inlined in `index.html` (8 of them get a 0.5 outline there) | npm package `bootstrap-icons@1.13.2` | MIT |

The files are unchanged. `mediapipe/LICENSE` is the Apache-2.0 text from github.com/google-ai-edge/mediapipe.

**Size:** about 25 MB in total. Each of the two WebAssembly builds is about 9 MB. MediaPipe picks `vision_wasm_internal` on browsers with WebAssembly SIMD (Chrome 91+, Firefox 89+, Safari 16.4+) and `vision_wasm_nosimd_internal` on older ones.

**To update MediaPipe:** run `npm pack @mediapipe/tasks-vision@<version>`, extract it, copy `vision_bundle.mjs` and `wasm/` here, and test with the network off.
