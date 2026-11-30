# Noteo

Learn piano and harmony from zero to Maestro. Desktop app (Windows first), built with Electron + Vite + TypeScript.

## Run it
```bash
npm install
npm run dev            # browser at http://localhost:5173 (Web MIDI works in Chrome/Edge)
npm run electron:dev   # desktop window (run `npm run dev` first, set NOTEO_DEV_URL=http://localhost:5173)
npm test               # 37 unit tests
npm run dist:win       # Windows installer + portable exe (run on Windows or in CI: see .github/workflows)
```
A ready-to-run unpacked build is in `Noteo-win-x64.zip`: unzip and launch `Noteo.exe`.

## What works
- **Ranks**: Rookie → Apprentice → Intermediate → Advanced → Pro → Virtuoso → Maestro (3 tiers each). XP comes from cleared passages (scaled by piece difficulty, accuracy, tempo, streak). Higher ranks also need mastered pieces of a given difficulty. Strictness, wait-mode, metronome and note names adapt to the rank.
- **Input**: MIDI keyboard (Web MIDI), acoustic piano via microphone (YIN pitch detection), computer keyboard for testing.
- **Practice**: sections of 0.5 / 1 / 2 / 3 / 4 bars, auto-suggested, or a custom bar selection. Rhythm is checked against the BPM with a count-in and metronome. Faulty bars are located on the score, isolated and looped, with the tempo easing off after repeated failures.
- **Intro + warm-up**: spoken intro (composer, key, time signature, accidentals, tempo), scale warm-up with 3 tries, then a demonstration and a replay.
- **Library**: 4 public-domain pieces included; import MIDI, MusicXML (.xml, .musicxml, .mxl).
- **Languages**: English, French, Spanish (interface and voice coach).

## Sounds (credits)
Instrument sounds are compact Opus conversions built by `tools/build-instruments.py` from free libraries:
- Grand Piano: Salamander Grand Piano V3 by Alexander Holm (Yamaha C5), CC BY 3.0 (6 of 16 velocity layers).
- Rhodes: jRhodes3d by Jeff Learman (Rhodes Mark I Stage 73), samples CC BY 4.0 (5 velocity layers).
- Acoustic guitar: Shinyguitar by D. Smolken / Karoryfer Samples, CC0 (4 velocity layers).
Notes cross-fade between velocity layers and honour a MIDI sustain pedal (CC64; space bar on the computer keyboard). Credits are also shown in Settings.

## Not done yet
- PDF import (needs optical music recognition), photo import.
- Harmony video courses (jazz, R&B, classical) and the harmonisation/improvisation exercises.
- Repeats are not unrolled in imported scores; only the first tempo of a file is used; falling-notes view.
- The score is drawn by a built-in renderer (no beams or ties yet); OpenSheetMusicDisplay is installed for a future richer engraving.
- The Windows build has not been run on a Windows machine yet.

## Voice (v5)
Spoken coach lines are pre-rendered neural-voice clips (`public/voices/{en,fr,es}`), generated offline with the
Kokoro-82M model (Apache-2.0) via `kokoro-onnx`. If a clip is missing, Noteo falls back to the system voice.
Score font: Bravura (SIL OFL 1.1), see `src/ui/fonts/BRAVURA-OFL.txt`.
