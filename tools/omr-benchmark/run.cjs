const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '../..');
const downloads = process.env.NOTEO_REFERENCES || path.join(process.env.USERPROFILE || '', 'Downloads');
const pairs = [{ name: 'Moonlight Sonata 3rd movement', pdf: path.join(downloads, 'Moonlight Sonata 3rd Movement.pdf'), ref: path.join(downloads, 'Moonlight-Sonate-Opus-27-(3rd-Movement).mid'), kind: 'mid' }];
for (const p of pairs) if (!fs.existsSync(p.pdf) || !fs.existsSync(p.ref)) { console.error('BLOCKED: required pair missing:', p); process.exitCode = 2; }
if (process.exitCode) process.exit();
const exe = process.env.AUDIVERIS_EXE || 'C:\\Program Files\\Audiveris\\Audiveris.exe';
if (!fs.existsSync(exe)) { console.error('BLOCKED: Audiveris missing at', exe); process.exit(2); }
const force = process.argv.includes('--force'), out = path.join(__dirname, 'output'); fs.mkdirSync(out, { recursive: true });
const existing = fs.existsSync(out) ? fs.readdirSync(out).find((f) => /\.(xml|musicxml|mxl)$/i.test(f)) : null;
if (!existing || force) {
  const started = Date.now();
  const r = spawnSync(exe, ['-batch', '-export', '-output', out, pairs[0].pdf], { encoding: 'utf8', timeout: 30 * 60 * 1000, maxBuffer: 256 * 1024 * 1024 });
  fs.writeFileSync(path.join(__dirname, 'logs', 'latest.log'), (r.stdout || '') + '\n' + (r.stderr || ''));
  if (r.status !== 0) { console.error('Audiveris failed:', r.status, r.error?.message || (r.stderr || r.stdout || '').slice(-2000)); process.exit(1); }
  console.log('Audiveris elapsed:', ((Date.now() - started) / 1000).toFixed(1), 's');
}
const find = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { const r = find(p); if (r) return r; } else if (/\.(xml|musicxml|mxl)$/i.test(e.name)) return p; } return null; };
const xmlFile = find(out); if (!xmlFile) { console.error('BLOCKED: no MusicXML output'); process.exit(2); }
const args = ['--input-type=module', '-e', `import {JSDOM} from 'jsdom';import fs from 'node:fs';const dom=new JSDOM('');globalThis.DOMParser=dom.window.DOMParser;const {parseMusicXml,parseMxl}=await import('./src/core/musicxml-import.ts');const {parseMidi}=await import('./src/core/midi-import.ts');const {validatePiece,pieceConfidence}=await import('./src/core/score-data.ts');const {compare}=await import('./tools/omr-benchmark/compare.ts');const a=parseMusicXml(fs.readFileSync(${JSON.stringify(xmlFile)},'utf8'));const e=parseMidi(fs.readFileSync(${JSON.stringify(pairs[0].ref)}));const result={piece:'Moonlight Sonata 3rd movement',generated:new Date().toISOString(),referenceKind:'MIDI (different edition/onsets may differ)',actualMeasures:a.measures.length,referenceMeasures:e.measures.length,suspectBars:a.suspect??[],confidence:pieceConfidence(a),validation:validatePiece(a),metrics:compare(a,e)};fs.writeFileSync('tools/omr-benchmark/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));`];
const run = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', ...args], { cwd: root, encoding: 'utf8' });
process.stdout.write(run.stdout); process.stderr.write(run.stderr); if (run.status !== 0) process.exit(run.status || 1);
