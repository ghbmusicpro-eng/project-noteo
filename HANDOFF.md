# NOTEO — project handoff (for continuing with another AI / developer)

Last updated: 2026-11-26 · current build: v8 (Windows, unpacked folder) · tests: Vitest (44+) all passing

## 1. What Noteo is
A piano / harmony learning **desktop app** (Windows first; macOS/iOS later) built as Electron + Vite + TypeScript.
The owner is a French speaker (works by voice, in the US/Eastern timezone, Windows 11 PC, MIDI keyboard).
Goals as stated by the owner:
- Levels and a **rank system**: Rookie → Apprentice → Intermediate → Advanced → Pro → Virtuoso → Maestro (XP + mastered-piece gates; placement test caps at Advanced).
- **Sheet-music import**: MusicXML / MXL and MIDI done; PDF import NOT done.
- **Input**: MIDI keyboard (Web MIDI), microphone (pitch detection), computer keyboard.
- **Rhythm checking** against the BPM, sections of ½–4 bars, **looped practice of faulty bars**, tempo easing, "slow catch-up" after 4 misses.
- Spoken coach + scale warm-up before each piece. UI languages **EN / FR / ES**.
- **Harmony video courses and exercises: NOT started** (wanted later).
- Adult / **Kid mode** (bigger UI, coloured notes, Do-Ré-Mi, stars).
- Realistic instrument sounds (piano, electric piano, guitar) with velocity layers and sustain pedal.
- Visual identity: **"Corail" theme** (cream #fff4e6, coral #ff6b57, teal #20b2aa, yellow #ffc94d), logo = **mini keyboard** (public/logo.svg, build/icon.ico).

## 2. Repository layout (all paths relative to the project root)
```
electron/main.cjs, preload.cjs         Electron shell (window icon = build/icon.ico)
src/main.ts                            entry; exposes window.noteo (App) for debugging
src/core/                              pure logic (unit-tested)
  types.ts        Piece{id,title,composer,notes,measures,bpm,keyFifths,mode,timeSig,pedals?,musicXml?}; beats = quarter notes
  musicxml-import.ts / midi-import.ts  importers (pedal marks: <pedal>, "Ped." words, MIDI CC64)
  chunker.ts, analysis.ts (difficulty), evaluator.ts (pitch+rhythm scoring, WaitMode), practice.ts (PracticeLoop incl. slow catch-up),
  warmup.ts, ranks.ts, pitch.ts (YIN), store.ts (Profile + Settings in localStorage), library.ts (4 public-domain pieces),
  fingering.ts (DP fingering, 1=thumb…5; staff1=right hand, staff2=left hand)
src/ui/
  app.ts          the App class: onboarding, home, library/import, intro, warm-up, practice, rank, settings, header (EN/FR/ES + adult/kid)
  session.ts      PracticeSession (plan of sections, focus loop on weakest bars)
  staff.ts        custom canvas score renderer (Bravura SMuFL glyphs, key/time signature, title/composer, pedal marks, virtual scrolling)
  keyboard.ts     on-screen piano: pressed-key colours + labels, animated hands overlay with fingering
  style.css, fonts/bravura.woff2
src/io/
  audio.ts        Web Audio: fallback synth, limiter, 3 metronome sounds (click/cowbell/pulse), playSequence with live metronome
  sampler.ts      velocity-layer sample player + sustain pedal (instruments/manifest.json)
  inputs.ts       MIDI/mic/keyboard inputs, CC64 pedal, space bar = pedal
  coach.ts        spoken coach: plays pre-rendered neural-voice clips (public/voices/{en,fr,es}), falls back to speechSynthesis
src/i18n/strings.ts   EN/FR/ES strings (same keys in all three objects)
public/instruments/   piano / rhodes / guitar samples (Opus, ~15 MB) + manifest.json
public/voices/        ~88 clips per language (~1.7 MB total)
tools/build-instruments.py   builds the Opus sample packs from SFZ libraries
tools/voices/render.py, render2.py   renders the coach clips with Kokoro (see §5)
tests/                Vitest specs (core, session, slow catch-up, fingering)
.github/workflows/build-windows.yml  CI for installer builds
```

## 3. Commands
```
npm install
npx tsc --noEmit            # strict typecheck
npx vitest run              # tests
npx vite build              # web bundle -> dist/
npx electron-builder --win dir --x64     # Windows unpacked build -> release/win-unpacked (works on Linux)
```
NSIS installer / portable exe need wine → use the GitHub Actions workflow instead. `signAndEditExecutable` is false, so the .exe keeps the default Electron file icon (window/taskbar icon is set via `icon:`).
Delivery so far: zip `release/win-unpacked` as `Noteo-win-x64-vN.zip`, user extracts it (Explorer "Extract all") and runs `Noteo.exe`.

## 4. Key behaviours (so you do not break them)
- **Practice**: default section size 4 bars; click a bar = play that bar; "Listen to selection" / "Listen to whole piece"; tempo slider hidden behind a "Tempo" button, can be changed live while listening (re-times from current position) or playing (restarts the attempt); metronome toggle works live; 3 metronome sounds.
- **Slow catch-up** (settings): after N misses in a row (default 4) the passage is played at 50 % tempo; two clean slow runs are required, then full tempo returns.
- **Score**: 4 bars per row when wide enough, ~11.5 px staff space, virtual scrolling (canvas shows only the visible band), auto-scroll to the active row, pedal marks under the bass staff, kid mode colours notes and uses solfège (FR/ES).
- **Hands overlay**: fingers point away from the player (like a real keyboard seen from above); active finger gets the note colour; option can be switched off (practice panel + Settings).
- **Instrument**: Piano default; the old basic synth is no longer selectable (still used only as a silent-load fallback). Old saved setting `synth` is migrated to `piano`.
- **Header**: EN/FR/ES switch + round adult/kid toggle on every screen (`App.view` re-renders the current screen).

## 5. Assets, licences, how they were made
- **Piano**: Salamander Grand Piano V3 (CC BY 3.0 — attribution required). **Electric piano**: jRhodes3d samples (CC BY 4.0 — attribution required). **Guitar**: Shinyguitar (CC0). Attribution lives in a collapsed "licences" block in Settings and in README. (The owner asked to hide bank names; attribution must stay somewhere because of CC BY.)
- Samples built with `python3 tools/build-instruments.py <sfzinstruments dir> public/instruments` from the GitHub repos `sfzinstruments/SalamanderGrandPiano`, `sfzinstruments/jlearman.jrhodes3d`, `sfzinstruments/karoryfer.shinyguitar`.
- **Score font** Bravura (SIL OFL 1.1), npm `@vexflow-fonts/bravura`, copied to `src/ui/fonts/`.
- **Coach voice**: clips generated offline with **Kokoro-82M** (Apache-2.0) through the `kokoro-onnx` Python package. Model files come from GitHub releases (`thewh1teagle/kokoro-onnx`, tag `model-files-v1.0`: `kokoro-v1.0.int8.onnx`, `voices-v1.0.bin`) because huggingface.co is blocked in the build sandbox. Voices: `af_heart` (EN), `ff_siwis` (FR), `ef_dora` (ES). Run: `python3 render.py <lang> 0 1` then `render2.py` for the two extra clips (needs `pip install kokoro-onnx soundfile`, ffmpeg with libopus). Output `out/<lang>/<id>.opus` → copy to `public/voices/`.
  Clip ids: static phrases, `rankup_<rank>`, `n_1`…`n_60` (bar numbers composed into sentences), `focus_prefix/focus_one/focus_to`, `loop_*`, `res_*`, `warm_*`, `intro`, `prac_finished`. Anything missing falls back to the system voice. Spoken text deliberately omits piece titles, BPM and wrong-note names (shown on screen only).
  Limits: FR voice is the weakest; numbers are spliced (slightly choppy). A better approach would be live neural TTS (Kokoro in a Python/ONNX sidecar or onnxruntime-node with an espeak-ng phonemizer for fr/es) — the npm `phonemizer` package only supports English.

## 6. Known issues / honest caveats
- Never run on Windows by the author of the code: only unit tests + headless Chrome checks. Sampler loading inside Electron (XHR on file://, CSP `connect-src 'self'`) is untested; if sounds are silent in the .exe, start there.
- Note-name labels overlap on dense chords; measure numbers can touch note names.
- Doigtés are heuristic (DP), not editorial; hands are a stylised drawing, not a real hand model (no usable free rigged model was found).
- Large imports may exceed the localStorage quota (imports are stored there).
- Repeats / voltas in MusicXML are not unrolled.
- The sampler has no looping for very long held notes.
- jRhodes3d: some web pages say CC BY-NC, the repo LICENSE says CC BY 4.0 (the repo file was treated as authoritative) — verify before commercial release.
- Window .exe file icon not embedded (see §3).

## 7. Backlog (owner's wishes, not done)
1. **Harmony video courses + exercises** (the original big ask).
2. PDF sheet-music import (OMR).
3. Logo final choice (owner picked the mini keyboard; two PDFs of alternatives were produced).
4. Auto-update (electron-updater) + signed installer via GitHub Actions; macOS build job; later iOS (Capacitor).
5. Omnisphere-quality sounds via an external MIDI host (owner owns Omnisphere).
6. Falling-notes view; repeats unrolling; better chord labels; persistence for big imports.
7. More natural voice (see §5).

## 8. Working notes for the next AI
- Owner speaks French; answer in French, short and concrete; the owner often dictates by voice (transcripts can be garbled — confirm when unsure).
- Always typecheck + test + visually check in headless Chrome (Playwright with system Chrome, `vite` dev server) before shipping; the owner cannot be asked to debug.
- The sandbox can reach npm/pip/GitHub but not huggingface.co or most sites.
- To open things on the owner's Windows PC an assistant needs a desktop-control tool; File Explorer was click-only (could not type or use "Extract all" reliably) — ask the owner to extract the zip themselves.
- Add a new UI string to all three language objects in `src/i18n/strings.ts`.

## v9 changes
- 3D hands: `src/ui/hand3d.ts` (three.js + FBXLoader, `public/hand/*`, rigged hand supplied by the owner — check its licence before public release). WebGL overlay on PianoView; 2D SVG hands remain as fallback. Black texture patches are repainted with skin tone in a shader hook.
- Keyboard is 88 keys (21–108) shown as a 36-semitone window that auto-follows the played zone (`PianoView.focus`).
- Fingering follows the supplied guide: a crossing is cheap only for thumb with finger 3/4 (tests for C major, both hands).
- BPM: metronome-icon button in the practice top bar (popover: tempo slider, metronome on/off, click/cowbell/pulse).
- English is the default language on first launch (choice remembered); EN/FR/ES header buttons. Piano is the default sound.
- v10: hand model/textures embedded in the JS bundle (no file/XHR loading), fixes 2D fallback showing in Electron.
- v12: clean uniform skin material (photo texture dropped), 88 keys always visible with hands scaled to them, each finger reaches its own key sideways and forward/back (closed-loop IK on bones), BPM button always coral.
- v13: practice view pages the staff two lines at a time and puts the keyboard+hands directly under it; settings panel moved below.
- v14: hammer strike on repeated notes (short visual gap + hover lift), hands never cross (min gap), per-finger rest curl from Paul White's Piano Technique, MusicXML dynamics (pp..ff, accents) -> playback velocity, staccato -> half length.
- v15: sources read in full or in large part: Paul White "Piano Technique" (all three 100k-char chunks of the pdfcoffee copy), Open Music Theory ch. "Other Aspects of Notation", Schmidt-Jones dynamics page, Chuan Chang "Fundamentals of Piano Practice" (thumb under/over, via search excerpts), several video-transcript pages. Applied: octave fingering (5 on white / 4 on black), articulation lengths (staccatissimo .25, staccato .5, portato .75, tenuto/slur 1, fermata 1.5), hairpins ramp velocity, Italian tempo words -> bpm when no metronome mark. NOT done: trill/tremolo playback, ritardando/accelerando, wrist rise on black-key groups, thumb "roll over" (Deppe/Chang).
- v16: more natural hands: whole-hand yaw tilt so a thumb on a black key and fingers on white keys all reach; finger bend/side limits; hand speed cap; hand distance feedback (learned reach); black-key contact point nearer the front edge.
- v17: hand pose is solved once per new set of notes (iterative IK offline) and then animated with plain smoothing + a separate lift/press curl; fixes vibration. Hands separated on goal poses so thumbs never stack.
- v18: trills (trill-mark), grace notes imported and played (src/core/ornaments.ts, expanded only at playback, display/grading unchanged); playSequence now receives vel/len/ornaments (callers used to drop them). Checked on the owner's nocturne-in-c-sharp-minor.mxl: 8 trills, 9 notes with grace notes (21 grace), rit./rall./allargando/A tempo NOT yet applied; wavy-line spanning several notes not handled.
- v19: tempo curve from rit./rall./allargando/accel./a tempo (core/tempo.ts, Piece.tempoMap, playSequence warp, listen follow uses warp); mordents, inverted turn, single tremolo, arpeggiate in expandOrnaments; mode guessed from title/bass when <mode> missing. NOT done: repeats/D.C./D.S./coda, 8va, tuplet check, una corda/sostenuto, glissando, two-note tremolo, fermata pause.
- v20: score view now draws dynamics, hairpins, text directions (rit./a tempo/dolce), articulations (accent/staccato/tenuto/marcato/fermata), trill+wavy line, mordents, turns (Piece.marks, Note.art; staff.ts). Hand IK: lat limit 0.75, 220 iters, hand slides by mean miss -> fingertips within ~2px (was up to 42px). Fingering: separateSounding() so simultaneous/held notes never share a finger. Latency: dt-based hand smoothing (30ms), AudioContext interactive, listen display compensated by outputLatency. Grace notes not drawn on staff; text marks placed above treble only.
- v21: listen mode displays expanded ornaments (trill = 2 pitches, 2 fingers, keys alternate; ornList/handNotesOrn/ornMode in app.ts); legato (slur/tenuto) fingers stay down to next note (+0.06), staccato lifts early (endOf).
- v22: built-in PDF reader (Library import of .pdf opens full-screen Chromium viewer in an iframe via blob URL; CSP frame-src blob:). PDFs are NOT converted to playable notes.
- v23: PDF score -> MusicXML via Audiveris CLI (electron main ipc noteo:omr; looks in Program Files\Audiveris\Audiveris.exe, AUDIVERIS_EXE env). Falls back to PDF reader. Accuracy = Audiveris accuracy; user should verify by listening/viewing.

## RULE FROM THE OWNER (2026-11-27)
Before doing any new request, FIRST tell the owner what you would do, roughly what it costs and what is not possible, then wait for his "go". Do not start coding on your own. Credit is nearly exhausted: keep it cheap.

## BACKLOG (items 1-3 of 2026-11-27 DONE in v24 except the PDF note editor)
4. Optional: tutorial/tour part (EN/FR/ES), repeats/D.C./D.S./coda, 8va, una corda/sostenuto, glissando, two-note tremolo, fermata pause, grace notes drawn on staff.
- v24: beams + shared chord stems (staff.ts engraving pass, beams per beat group, 2 levels); falling-notes mode (ui/falling.ts, button on piece cards, waits for right key, speed slider, hand filter); PDF import: no silent fallback to the viewer, errors shown 15s, 30 min timeout, Piece.suspect = measures whose durations don't add up (drawn red with warning). Not done: note/duration editor, 3rd beam level, beams across rests.
- v25: MIDI hand split by DP (splitHands in midi-import.ts) instead of fixed middle C; staff spacing half time / half onset-rank (onsetsOf in staff.ts); perRowFor(width,sp,piece) reduces measures per row for crowded bars. Checked on Moonlight 3rd mvt MIDI. Not done: voice separation within a hand, pedal marks are crowded on MIDI imports.
- v26: OMR errors now show the real Audiveris message (regex fixed: 'noteo:omr' colon broke it) + log at %TEMP%\noteo-omr.log.
- v27: stuck notes (Inputs.held map, watchdog 8 s w/o pedal, releaseAll on blur/hidden/mode change, on-screen piano release via window pointerup, CC123); mic: no app sound for mic notes (`lastSilent`), attack-ratio + pitch-stability voice rejection, noise-floor calibration (first ~1.2 s), `level`/`noiseFloor` exposed (no meter UI yet); MIDI import of performed files: `src/core/quantize.ts` (pulse estimate + PLL, tempo corrected: Moonlight => 156 bpm, 16th grid), pedal merge; staff sp 8.5, up to 6 bars/row. NOT done: Verovio spike, rests/ties/slurs, comparison test vs PDF, persistence investigation.
- v28: engraving rules in src/core/engrave.ts (stem dir by furthest note, stem tips to middle line, beam slope contour/cap/snap/level when inner note pokes, displaced seconds in chords). Not visually checked headless.
- v29: mic gate relaxed (onset 1.35, gate=max(sens,floor*1.6), prob>.8, default sens .006) + live text meter in status; synthetic piano tests; staff density factor 2.8 (fewer bars/row), names hidden on dense pieces.
- v30: diagnostics in status bar (hears note/Hz/prob, last emitted note + source). Mic reported wrong note (played Bb4, got G3); detector sweep on clean synthetic notes had 0 errors, so cause is real-signal or input source: investigate with the diagnostics.
- v31: mic device picker (Settings), mic error text, MIDI hint when keyboard connected. Detector sweep: 0 errors to SNR 10 dB incl. inharmonicity/weak fundamental; so failures are signal path. Folder access to %TEMP% (omr log) was denied by classifier.

## v32 (2026-11-30) — Visual re-skin + new feature modules

### Visual re-skin (DONE, verified)
- Simply Piano-inspired purple palette: background `#3b1c5a`, cards `#4a2575`, violet gradient accents `#9b5de5`→`#c77dff`, white text.
- UI font changed to **Baloo 2** (400 + 700, stored in `src/ui/fonts/`, declared via `@font-face` in `style.css`).
- Bravura remains the notation font (music canvas stays white with dark ink via `.staffwrap` overrides).
- Note/key colors left untouched — they are musical color-coding, not app chrome.
- Verified: tsc clean, 80/80 tests pass, screenshot at `C:\Users\ghbmu\noteo-reskin.png`.

### New core modules (WRITTEN, typecheck + unit-tested, NOT visually verified)
- `src/core/score-data.ts` — extended data model: key/time per bar, tempo map, articulations, ornaments, dynamics, pedal, 8va, repeats, confidence per measure, validators.
- `src/core/chords.ts` — chord recognition from pitch-class sets: root, quality, inversions.
- `src/core/training.ts` — dictation/reading exercise generation, grading (pitch + timing separately), phrase quantisation, monophonic transcription.
- `src/core/theory.ts` — intervals, scales/modes, key signatures, Roman numerals, cadences.
- `src/core/runner.ts` — jumping-character game logic: obstacle generation, chord matching, hit/miss windows, lives/score/combo.
- `src/core/export.ts` — MusicXML/MIDI export from the data model, repeat unrolling.
- `src/ui/activities.ts` — notation trainer UI (dictation, reading, import modes).
- `src/ui/score-tools.ts` — per-measure correction editor (pitch, duration, voice, add/delete note).

### OMR benchmark (PARTIAL)
- `tools/omr-benchmark/` created with `run.cjs` and `compare.ts`.
- Audiveris baseline on Moonlight 22-page PDF: **crashed at page 19** (`Error in export`, JVM heap exhaustion). Pages 1–18 processed, no MusicXML output. Log at `tools/omr-benchmark/logs/moonlight.stdout.log`.
- `OMR-RESULTS.md` written with honest baseline numbers.
- **Not fixed**: Audiveris heap, page-range processing, OCR languages, 8va linking, pedal/staccato confusion.

### Known limits (honest)
- New UI features compile and pass unit tests but were **not opened in a browser**.
- OMR accuracy numbers **not available** — Audiveris produced no MusicXML.
- Polyphonic mic detection, theory games hub UI, and jumping-character game canvas are written in core logic but **not wired into app navigation**.
