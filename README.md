# Transkript

Speech to text on your phone, entirely on the device. An installable PWA (made for Android, works in desktop
Chrome too) that runs **Cohere Transcribe 2 Nano** in the browser with ONNX Runtime Web — WebGPU where available,
otherwise WebAssembly on the CPU. Audio and text never leave the device. UI in German.

## Features

- **Record** and transcribe — live while you speak, or after you stop (toggle "Live mitschreiben")
- **Transcribe audio files** (mp3, m4a, ogg/opus, wav, webm, …), also via Android's **share menu**
  (e.g. share a voice message from a messenger to "Transkript")
- 14 languages: German (default), English, French, Spanish, Italian, Dutch, Polish, Portuguese, Greek, Arabic,
  Japanese, Korean, Vietnamese, Chinese, or automatic detection
- Editable result, copy, share
- History stored locally (IndexedDB), deletable per entry
- Works offline after the first load; the model (~290 MB) is downloaded once and kept in the browser's
  private file storage (persistent storage is requested)

## Install on Android

1. Open the app's URL in **Chrome** on your phone (e.g. `https://<user>.github.io/transkript-pwa/`).
2. Tap **"Modell laden"** once (≈290 MB — use Wi-Fi). Wait for "Bereit."
3. Chrome menu (⋮) → **"Zum Startbildschirm hinzufügen" / "App installieren"**.
4. Open it from the home screen. Allow microphone access on the first recording.

After installing, "Transkript" appears as a target in the Android share sheet for audio files.

Performance depends on the phone: on WebGPU-capable devices (recent Chrome on Android 12+ with a supported GPU)
it runs well faster than real time; on the CPU fallback it is slower, so live mode may lag on older phones —
use "after stop" mode there.

## Development

```sh
npm install          # TypeScript + type packages only
npm run build        # src/ -> js/ (committed, no bundler)
npm run serve        # http://localhost:8791 with COOP/COEP headers
```

GitHub Pages can't send the `Cross-Origin-Opener-Policy`/`Cross-Origin-Embedder-Policy` headers that multi-threaded
WASM needs, so `sw.js` adds them (the page reloads once on the first visit). Paths are relative, so the app works
from any sub-path.

Layout:

- `src/app.ts`, `src/history.ts` — the app
- `src/engine/` — Earshot's browser engine, copied unchanged
- `assets/` — Earshot's mel filters and tokenizers
- `sw.js` — offline cache, cross-origin isolation, share target
- `scripts/icons.py` — draws the icons

## Credits

- **[Earshot](https://github.com/rjwittams/earshot)** by Robert Wittams — the in-browser engine
  (feature extraction, ONNX encoder/decoder, hand-written WebGPU decoder, live VAD session, model storage).
  Apache-2.0; see `NOTICE` and `LICENSE-APACHE-2.0`.
- **Cohere Transcribe 2 Nano** by Cohere, ONNX q4 conversion
  [rjwittams/cohere-transcribe-2-nano-onnx-q4](https://huggingface.co/rjwittams/cohere-transcribe-2-nano-onnx-q4).
- **[ONNX Runtime Web](https://onnxruntime.ai/)** (MIT), loaded from jsDelivr.

## License

MIT (see `LICENSE`) for this app's own code; Earshot's files remain under Apache-2.0.
