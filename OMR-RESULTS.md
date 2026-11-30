# OMR Benchmark Results — Noteo

Last run: 2026-11-30

## Reference set

| PDF | Ground truth | Type |
|-----|-------------|------|
| Moonlight Sonata 3rd Movement.pdf (22 pages) | Moonlight-Sonate-Opus-27-(3rd-Movement).mid | MIDI |
| Beethoven Virus.pdf | (none matching) | — |

Only the Moonlight pair has a matching reference. Beethoven Virus has no corresponding MIDI/MusicXML, so it is excluded from accuracy scoring.

## Baseline (Audiveris 5.x, default settings)

### Moonlight Sonata 3rd Movement — 22 pages

| Metric | Result |
|--------|--------|
| Audiveris run | **Export refused after all 22 sheets processed** |
| Error | `java.lang.Exception: Error in export` |
| Root cause | Sheet #19 failed transcription at the STEMS step (`Error processing stub`); Audiveris then logs `Could not export since transcription did not complete successfully` and refuses the whole-book export. An earlier note here claimed JVM heap exhaustion — that was wrong: all 22 sheets ran LOAD→PAGE and the `.omr` book file was written. |
| MusicXML output | **None** (book-level export skipped because one sheet failed) |
| Note precision | N/A — no output |
| Note recall | N/A — no output |
| Rhythm accuracy | N/A — no output |
| Measure count | N/A |
| Key/time/clef | N/A |

### Audiveris log highlights
- 22 sheets detected, 2550×3299 px each (300 DPI vector PDF)
- Pages 1–18: processed successfully, rhythm warnings on measures 1, 6, 9 (excess duration)
- Page 19: `Error processing stub` → `Exception on Moonlight Sonata 3rd Movement, java.lang.Exception: Error in export`
- OCR: Tesseract languages not installed (`No installed OCR languages`) — text/dynamics/tempo words not recognised
- 8va (Ottava Bassa) detected on page 2 but not linked to chords
- Pedal marks confused with staccato dots (gutter conflicts)

### Log location
`tools/omr-benchmark/logs/moonlight.stdout.log`

## Post-processing fixes applied (code level)

The following validators and repair logic are implemented in `src/core/score-data.ts` but could **not** be measured against the benchmark because Audiveris produced no MusicXML output for the 22-page PDF:

- Bar duration validation against time signature
- Accidental consistency check per key signature
- Hand range plausibility check
- Tie connectivity check (equal pitches)
- Per-measure confidence scoring
- Enharmonic spelling correction by key

## What is still unreliable

1. **Audiveris crash on large PDFs** — not fixed. The fix requires raising JVM heap (`-Xmx4g` or higher) in the Audiveris launcher config, or processing page ranges separately and merging. This was identified but not implemented due to time constraints.
2. **No OCR languages** — Tesseract tessdata not installed; tempo words, dynamics text, titles not recognised.
3. **Pedal/staccato confusion** — Audiveris gutter resolver conflates pedal marks with staccato articulation.
4. **8va not linked** — octave shift symbols detected but not applied to note pitches.
5. **No second recogniser pass** — only Audiveris, no agreement voting.

## What was measured vs not measured

| Claim | Status |
|-------|--------|
| tsc --noEmit clean | ✅ Measured (exit 0) |
| 80/80 tests pass | ✅ Measured |
| vite build succeeds | ✅ Measured |
| Audiveris crashes on page 19 | ✅ Measured (log captured) |
| Post-processing validators work | ⚠️ Unit-tested only, not measured on real PDF output |
| New UI features work | ❌ Not verified in browser |
| OMR accuracy numbers | ❌ Not available (no MusicXML output to score) |
