import { h, clear } from './dom';
import { t, setLang, getLang, spokenKey } from '../i18n/strings';
import { LIBRARY } from '../core/library';
import { difficulty, difficultyLabel, keyName, scaleName, scaleNotes } from '../core/analysis';
import { noteName } from '../core/analysis';
import { parseMidi } from '../core/midi-import';
import { parseMusicXml, parseMxl } from '../core/musicxml-import';
import { judgeDynamics, judgePedal } from '../core/expression';
import { balanceDynamics } from '../core/loudness';
import { buildPiece, kindOf, type PieceSource } from '../core/import-source';
import { saveSource, loadSource, deleteSource } from '../io/source-store';
import { migratePiece, SCHEMA_VERSION, type Piece, type Lang } from '../core/types';
import { RANKS, addXp, assistFor, computeRank, gateProgress, masterPiece, newProfile, placementProfile, rankProgress, touchStreak, xpForAttempt, xpForWarmup, type Profile, type RankDef } from '../core/ranks';
import { loadProfile, saveProfile, loadSettings, saveSettings, today, PALETTES, type Settings } from '../core/store';
import { navIcon, PALETTE_NAMES } from './nav-icons';
import { settingsMascot, homeMascot } from './mascot';
import { avatarPicker, avatarSvg } from './avatars';
import { videosScreen } from './videos';
import { toggleCard } from './toggle-card';

const ONOFF = { en: { on: 'On', off: 'Off' }, fr: { on: 'Activé', off: 'Désactivé' }, es: { on: 'Activado', off: 'Desactivado' } };
const PATH_TXT = {
  en: { piano: 'Piano', piece: 'My piece', profile: 'Profile', later: 'Come back to it later', slow: 'Slow down', next: 'Continue', impTitle: 'Bring your piece', impText: 'Noteo will teach it to you in small passages.', web: 'On the web, a PDF does not become a piece to learn. Choose a MusicXML or MIDI file.', mine: 'Choose my file', builtin: 'Use a provided piece', skip: 'Later', settings: 'Settings', pieces: 'My pieces' },
  fr: { piano: 'Piano', piece: 'Morceau', profile: 'Profil', later: 'Y revenir plus tard', slow: 'Ralentir', next: 'Continuer', impTitle: 'Apporte ton morceau', impText: 'Noteo te l’apprend par petits passages.', web: 'Sur le web, un PDF ne devient pas un morceau à apprendre. Choisis un fichier MusicXML ou MIDI.', mine: 'Choisir mon fichier', builtin: 'Prendre un morceau fourni', skip: 'Plus tard', settings: 'Réglages', pieces: 'Mes morceaux' },
  es: { piano: 'Piano', piece: 'Pieza', profile: 'Perfil', later: 'Volver más tarde', slow: 'Más despacio', next: 'Continuar', impTitle: 'Trae tu pieza', impText: 'Noteo te la enseña en pasajes cortos.', web: 'En la web, un PDF no se convierte en una pieza para aprender. Elige un archivo MusicXML o MIDI.', mine: 'Elegir mi archivo', builtin: 'Usar una pieza incluida', skip: 'Más tarde', settings: 'Ajustes', pieces: 'Mis piezas' },
};
const pathText = () => PATH_TXT[getLang() as 'en' | 'fr' | 'es'] ?? PATH_TXT.en;
import { ScaleWarmup } from '../core/warmup';
import { PianoView, type HandPress } from './keyboard';
import { assignFingering, pieceFingering } from '../core/fingering';
import { renderStaff, resultsMap, perRowFor, rowCountOf, type Layout } from './staff';
import { EngravedScore } from './engraved';
import { tempoFader } from './tempo-fader';
import { levelsScreen } from './levels';
import { tilesGame } from './tiles';
import { cMajorLabel } from './pianotiles';
import { gamesScreen } from './games';
import { addDailyXp, importSheet } from './home';
import { chordRunner } from './chordrun';
import { buildPianoPath, buildPiecePath, currentStep, loadJourney, markPassed, markLater, chooseBuiltin, resetJourney, type Step } from '../core/journey';
import { pathScreen, type Tab } from './path';
import { TIERS, tierText, exerciseTitle, tierOf, getTier, setTier, resetDifficulty, reportResult } from './tiers';
import type { Exercise } from '../core/exercises';
import { exerciseToPiece } from '../core/exercises';
import { startLevel, levelInfo, levelStars } from './levels';
import { PracticeSession } from './session';
import { Inputs, bindComputerKeyboard } from '../io/inputs';
import { makeWarp } from '../core/tempo';
import { openFalling } from './falling';
import { expandOrnaments } from '../core/ornaments';
import { audio, outputDelay, click, playNote, playSequence, setMetroSound, stopSequence } from '../io/audio';
import { sampler, type InstrumentInfo } from '../io/sampler';
import { englishScaleClip } from '../io/scale-clips';
import { say, sayClips, setVoiceEnabled, stopSpeaking } from '../io/coach';
import type { ChunkSize } from '../core/chunker';
import type { EvalReport } from '../core/evaluator';

const IMPORTS_KEY = 'noteo.imports.v1';
const loadImports = (): Piece[] => {
  try {
    const arr: unknown = JSON.parse(localStorage.getItem(IMPORTS_KEY) || '[]');
    return Array.isArray(arr) ? arr.map(migratePiece).filter((p): p is Piece => p !== null).map(balanceDynamics) : [];
  } catch { return []; }
};
const saveImports = (p: Piece[]) => { try { localStorage.setItem(IMPORTS_KEY, JSON.stringify(p.map((x) => ({ ...x, musicXml: undefined })))); } catch { /* quota */ } };

/** Exercises already shown in the "Piano Tiles" screen; the others keep their own for now. */
const TILES_EXERCISES = new Set(['I1']);

export class App {
  profile: Profile = loadProfile();
  settings: Settings = loadSettings();
  imports: Piece[] = loadImports();
  inputs = new Inputs();
  root: HTMLElement;
  private cleanup: (() => void)[] = [];
  private midiName: string | null = null;
  private midiDevices: { id: string; name: string }[] = [];
  private toastEl: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.toastEl = h('div', { class: 'toast' });
    document.body.append(this.toastEl);
    setLang(this.profile.lang);
    setVoiceEnabled(this.settings.voice);
    this.inputs.micSensitivity = this.settings.micSensitivity;
    this.inputs.micDeviceId = this.settings.micDeviceId ?? '';
    this.inputs.onStatus = (s) => { this.midiName = s.midiName; this.midiDevices = s.devices; this.updateStatus(); };
    bindComputerKeyboard(this.inputs);
    this.inputs.startSafety();
    // live microphone meter next to the status text: shows what the mic hears and whether it passes the gate
    window.setInterval(() => {
      const NM = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
      const nm = (m: number) => NM[m % 12] + (Math.floor(m / 12) - 1);
      const le = this.inputs.lastEmit, recent = performance.now() - le.t < 4000;
      const last = recent ? `   last: ${nm(le.midi)} (midi ${le.midi}, ${le.src})` : '';
      if (this.settings.input !== 'mic') { if (recent) this.statusEl.textContent = 'MIDI' + last; return; }
      if (this.inputs.micError) { this.statusEl.textContent = 'Micro: ' + this.inputs.micError; return; }
      const lv = this.inputs.level, g = Math.max(1e-6, this.inputs.gate);
      const n = Math.max(0, Math.min(10, Math.round((lv / (g * 3)) * 10)));
      const d = this.inputs.diag, hear = lv >= g && d.freq > 0 ? `  hears ${nm(Math.round(69 + 12 * Math.log2(d.freq / 440)))} ${Math.round(d.freq)}Hz p${d.prob.toFixed(2)}` : '';
      this.statusEl.textContent = (this.midiName ? '⚠ clavier MIDI détecté: choisis MIDI dans Réglages pour des notes exactes — ' : '') + t('status.mic') + (this.inputs.micLabel ? ' [' + this.inputs.micLabel.slice(0, 22) + ']' : '') + '  ' + '▮'.repeat(n) + '▯'.repeat(10 - n) + hear + last;
    }, 120);
    // In mic mode the real piano is already sounding: never play our own sound for notes heard through the microphone.
    this.inputs.on((m, _t, vel) => { if (this.inputs.lastSilent) return; if (sampler.ready) sampler.noteOn(m, vel); else playNote(m, 0, 0.6, vel); });
    this.inputs.onOff((m) => sampler.noteOff(m));
    this.inputs.onPedal((d) => sampler.pedal(d));
    this.applyMode();
    setMetroSound(this.settings.metroSound);
    void this.applyInstrument(this.settings.instrument, false);
    void this.inputs.setKind(this.settings.input, this.settings.midiDeviceId);
    this.settings.onboarded ? this.home() : this.onboarding();
    // rebuild older imports from their kept original files (new notation features), in the background
    void this.upgradeImports();
  }

  // ---------------------------------------------------------------- instruments
  async applyInstrument(id: string, announce = true) {
    this.settings.instrument = id as Settings['instrument'];
    this.save();
    try {
      await sampler.load(id, (d, n) => { if (announce && (d === n || d % 20 === 0)) this.toast(`${t('set.loading')} ${Math.round((d / n) * 100)}%`, 'info', 1200); });
      if (announce) this.toast('✓ ' + (sampler.current?.name ?? id), 'good');
    } catch (e) {
      this.toast(t('lib.error', { msg: (e as Error).message }), 'bad', 5000);
    }
  }

  metroPills(): HTMLElement {
    const kinds = ['click', 'cowbell', 'pulse'] as const;
    const row = h('div', { class: 'row' }, ...kinds.map((k) => h('button', { class: 'pill small' + (this.settings.metroSound === k ? ' on' : ''), onclick: () => {
      this.settings.metroSound = k; setMetroSound(k); this.save(); click(0, true, k);
      row.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', kinds[i] === k));
    } }, t('metro.' + k))));
    return row;
  }

  applyMode() {
    document.documentElement.classList.toggle('kid', this.settings.mode === 'kid');
    document.documentElement.dataset.palette = PALETTES.includes(this.settings.palette) ? this.settings.palette : 'violet';
  }

  instrumentPills(insts: InstrumentInfo[], onDone: () => void): HTMLElement {
    const label = (id: string) => t('inst.' + id);
    return h('div', { class: 'row' }, ...insts.map((i) => h('button', { class: 'pill' + (this.settings.instrument === i.id ? ' on' : ''), onclick: async () => { await this.applyInstrument(i.id); onDone(); } }, label(i.id))));
  }

  // ---------------------------------------------------------------- helpers
  toast(msg: string, kind: 'info' | 'good' | 'bad' = 'info', ms = 3200) {
    this.toastEl.textContent = msg;
    this.toastEl.className = `toast show ${kind}`;
    setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
  save() { saveProfile(this.profile); saveSettings(this.settings); }
  private leave() { this.cleanup.forEach((f) => f()); this.cleanup = []; stopSpeaking(); }
  private statusEl = h('span', { class: 'status' });
  updateStatus() {
    const k = this.settings.input;
    this.statusEl.textContent = k === 'midi' ? (this.midiName ? t('status.midi', { name: this.midiName }) : t('status.nomidi')) : k === 'mic' ? t('status.mic') : t('status.kbd');
    this.statusEl.className = 'status ' + (k === 'midi' && !this.midiName ? 'warn' : 'ok');
  }
  private shell(active: string, body: HTMLElement) {
    this.leave();
    clear(this.root);
    const rp = rankProgress(this.profile);
    const nav = h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('img', { class: 'logoimg', src: './noteo/noto-g.svg', alt: '' }), h('span', {}, 'note', h('span', { style: { color: 'var(--orange)' } }, 'o'))),
      h('nav', {}, ...this.navTabs(active).map(({ icon, label, on, open }) =>
        h('button', { class: 'tab icon' + (on ? ' on' : ''), title: label, 'aria-label': label, 'aria-current': on ? 'page' : 'false', onclick: open }, navIcon(icon)))),
      h('button', { class: 'lg-cycle', title: { en: 'Language: English', fr: 'Langue : Français', es: 'Idioma: Español' }[getLang() as 'en' | 'fr' | 'es'], 'aria-label': { en: 'Language: English', fr: 'Langue : Français', es: 'Idioma: Español' }[getLang() as 'en' | 'fr' | 'es'], onclick: () => { const order: Lang[] = ['en', 'fr', 'es']; const next = order[(order.indexOf(getLang() as Lang) + 1) % order.length]; this.profile = { ...this.profile, lang: next }; setLang(next); this.save(); this.view?.(); } }, getLang().toUpperCase()),
      h('button', { class: 'modebtn' + (this.settings.mode === 'kid' ? ' kid' : ''), title: t('set.mode'), onclick: () => { this.settings.mode = this.settings.mode === 'kid' ? 'adult' : 'kid'; if (this.settings.mode === 'kid') this.settings.showNames = true; this.save(); this.applyMode(); this.view?.(); } }, t('set.mode.' + this.settings.mode)),
      h('div', { class: 'chip rank', title: `${this.profile.xp} XP` }, `${t('rank.' + rp.rank.id)} ${['I', 'II', 'III'][rp.tier - 1]}`),
      h('button', { class: 'avatar-btn', title: this.profile.name, 'aria-label': this.profile.name, onclick: () => this.settingsScreen() }, avatarSvg(this.profile.avatar || 'noto', 40)),
      this.statusEl);
    this.updateStatus();
    this.root.append(nav, h('main', {}, body));
  }
  instCatalog: InstrumentInfo[] = [];
  private view: (() => void) | null = null;
  private rankName = (r: RankDef) => t('rank.' + r.id);

  /** Guided path: the home screen. */
  pendingPassage: [number, number] | null = null;
  private pathStep: string | null = null;
  private pathTab: 'piano' | 'piece' = 'piano';

  /** The four sections, shared by the top bar and the path's side menu. */
  private navTabs(active: string): Tab[] {
    const L = pathText();
    const at = active === 'videos' ? 'videos' : active === 'rank' || active === 'settings' ? 'rank' : active === 'piece' || active === 'library' ? 'library' : 'levels';
    return ([
      ['levels', L.piano, () => { this.pathTab = 'piano'; this.home(); }],
      ['library', L.piece, () => { this.pathTab = 'piece'; this.home(); }],
      ['videos', t('nav.videos'), () => this.videos()],
      ['rank', L.profile, () => this.rankScreen()],
    ] as const).map(([icon, label, open]) => ({ icon, label, on: icon === at, open }));
  }

  learn() {
    this.view = () => this.learn();
    if (this.sessionStart && Date.now() - this.sessionStart >= 300000) {
      this.sessionStart = 0;
      this.toast({ en: '5 minutes of playing: great session. You can stop here.', fr: '5 minutes de jeu : belle séance. Tu peux t’arrêter là.', es: '5 minutos tocando: buena sesión. Puedes parar aquí.' }[getLang() as 'en' | 'fr' | 'es'], 'good', 6000);
    }
    const state = loadJourney();
    const stars = levelStars();
    const builtin = LIBRARY.find((p) => p.id === state.builtin);
    const pieces = builtin ? [...this.imports, builtin] : this.imports;
    const steps = this.pathTab === 'piece'
      ? buildPiecePath({ pieces, mastered: (id) => !!this.profile.mastered[id], state })
      : buildPianoPath({ tier: getTier(), lessons: levelInfo().map((_, i) => (stars[i] ?? 0) > 0), warmups: this.profile.warmups, hasPiece: pieces.length > 0, state });
    const section = this.pathTab === 'piece' ? 'piece' : 'levels';
    this.shell(section, pathScreen({
      today: today(), streak: this.profile.streak, goal: 30, steps, current: currentStep(steps, state),
      onStep: (s) => this.openStep(s), nav: this.navTabs(section),
    }));
  }

  private starter(): Piece {
    return [...LIBRARY].sort((a, b) => difficulty(a) - difficulty(b))[0];
  }

  private sessionStart = 0;
  private lastStepAt = 0;

  private openStep(s: Step) {
    this.pathStep = null;
    this.pendingPassage = null;
    const now = Date.now();
    if (!this.sessionStart || now - this.lastStepAt > 600000) this.sessionStart = now;
    this.lastStepAt = now;
    if (s.kind === 'lesson') this.shell('levels', startLevel(s.lesson, (x) => this.award(x), () => this.learn(), false));
    else if (s.kind === 'keys') this.keysStep(s.id, s.count);
    else if (s.kind === 'exercise' && TILES_EXERCISES.has(s.ex.id)) this.tilesStep(s.id, s.ex);
    else if (s.kind === 'exercise') this.exerciseStep(s.id, s.ex);
    else if (s.kind === 'falling') this.fallingStep(s.id, s.ex);
    else if (s.kind === 'warm') this.warmup(s.id === 'warm:0' ? this.starter() : this.imports[0] ?? this.starter(), () => { markPassed(s.id); this.learn(); }, 'levels');
    else if (s.kind === 'game') { markPassed(s.id); this.shell('games', gamesScreen(this.inputs, (x) => this.award(x), () => this.learn(), s.game)); }
    else if (s.kind === 'import') this.importStep(s.id);
    else if (s.kind === 'passage' || s.kind === 'whole') this.openPiece(s.id, s.piece, s.kind === 'passage' ? [s.passage.firstMeasure, s.passage.lastMeasure] : null);
  }

  /** First keys: the lit key is played, with one new note per step. */
  private keysStep(id: string, count: number) {
    this.view = () => this.keysStep(id, count);
    const lang = getLang() as 'en' | 'fr' | 'es';
    const known = [60, 62, 64, 65, 67].slice(0, count);
    const fresh = known[count - 1];
    const seq = [fresh, fresh, ...known, ...[...known].reverse(), fresh];
    let i = 0;
    const msg = h('p', { class: 'msg' });
    const holder = h('div', {});
    const body = h('div', { class: 'page narrow' },
      h('button', { class: 'ghost', onclick: () => this.learn() }, '← ' + t('common.back')),
      h('h2', {}, { en: 'New note: ', fr: 'Nouvelle note : ', es: 'Nueva nota: ' }[lang] + noteName(fresh % 12, 0)),
      h('p', {}, { en: 'Play the lit key.', fr: 'Joue la touche allumée.', es: 'Toca la tecla iluminada.' }[lang]),
      msg, holder);
    this.shell('levels', body);
    const piano = new PianoView(holder, 21, 108, (m) => this.inputs.emit(m), 25, (m) => this.inputs.release(m));
    piano.focus(60, 72);
    const show = () => {
      msg.textContent = `${noteName(seq[i] % 12, 0)} · ${i + 1} / ${seq.length}`;
      piano.clear(); piano.mark([seq[i]], 'expect');
    };
    const offUp = this.inputs.onOff((m) => piano.release(m));
    const off = this.inputs.on((m) => {
      if (i >= seq.length) return;
      piano.press(m);
      if (m % 12 !== seq[i] % 12) { piano.flash(m, 'bad'); return; }
      i++;
      if (i < seq.length) { show(); piano.flash(m, 'ok'); return; }
      piano.clear(); piano.flash(m, 'ok');
      markPassed(id);
      this.award(10);
      msg.textContent = { en: 'Well done!', fr: 'Bravo !', es: '¡Muy bien!' }[lang];
      body.append(h('button', { class: 'primary big', onclick: () => this.learn() }, pathText().next));
    });
    this.cleanup.push(off, offUp);
    show();
  }

  /** Same exercise as a level, but shown as falling notes on a staff instead of lighting up the keyboard. */
  private fallingStep(id: string, ex: Exercise) {
    this.view = () => this.fallingStep(id, ex);
    const L = tierText();
    const back = h('button', { class: 'ghost', onclick: () => this.learn() }, '← ' + t('common.back'));
    const title = h('h2', {}, exerciseTitle(ex));
    const holder = h('div', {});
    this.shell('levels', h('div', { class: 'page narrow' }, back, title, holder));
    const startLbl = { en: 'Start', fr: 'Commencer', es: 'Empezar' }[getLang() as 'en' | 'fr' | 'es'] ?? 'Start';
    const handle = openFalling(exerciseToPiece(ex), this.inputs, {
      back: t('common.back'), start: startLbl, both: 'Both', right: 'Right', left: 'Left', again: L.retry, done: pathText().next, wait: '…',
    }, {
      embedded: true,
      onClose: () => this.learn(),
    });
    holder.replaceWith(handle.el);
    this.cleanup.push(() => handle.stop());
    const origStop = handle.stop;
    handle.stop = () => { markPassed(id); this.award(15); origStop(); };
  }

  /** A piano exercise: notes (or chords) played one after the other, with a limit of wrong notes. */
  /** Exercise in the "Piano Tiles" screen: its notes slide on the staff towards the orange line. */
  private tilesStep(id: string, ex: Exercise) {
    this.view = () => this.tilesStep(id, ex);
    const game = tilesGame({
      steps: ex.notes, label: cMajorLabel(), inputs: this.inputs, onBack: () => this.learn(), onNext: () => this.learn(),
      onEnd: (won) => { if (won) { markPassed(id); this.award(15); } reportResult(won); },
    });
    this.shell('levels', game.el);
    this.cleanup.push(game.stop);
  }

  private exerciseStep(id: string, ex: Exercise) {
    this.view = () => this.exerciseStep(id, ex);
    const L = tierText();
    const hidden = ex.group === 'P' || ex.group === 'M';
    const max = hidden ? 1 : 2;
    let i = 0, errors = 0, over = false, left = [...ex.notes[0]];
    const info = h('p', { class: 'dim' });
    const msg = h('p', { class: 'msg' });
    const actions = h('div', { class: 'row' });
    const holder = h('div', {});
    const body = h('div', { class: 'page narrow' },
      h('button', { class: 'ghost', onclick: () => this.learn() }, '← ' + t('common.back')),
      h('h2', {}, exerciseTitle(ex)), h('p', {}, hidden ? L.read : L.lit), info, msg, actions, holder);
    this.shell('levels', body);
    const piano = new PianoView(holder, 21, 108, (m) => this.inputs.emit(m), 88, (m) => this.inputs.release(m));
    const all = ex.notes.flatMap((g) => g);
    piano.focus(Math.min(...all), Math.max(...all));
    const show = (reveal = !hidden) => {
      info.textContent = `${i + 1} / ${ex.notes.length} · ${L.errors} ${errors} / ${max}`;
      msg.textContent = left.map((m) => noteName(m % 12, 0)).join(' + ');
      piano.clear();
      if (reveal) piano.mark(left, 'expect');
    };
    const finish = (won: boolean) => {
      over = true;
      piano.clear();
      info.textContent = `${L.errors} ${errors} / ${max}`;
      msg.textContent = won ? L.won : L.lost;
      if (won) { markPassed(id); this.award(15); }
      reportResult(won);
      actions.replaceChildren(won
        ? h('button', { class: 'primary big', onclick: () => this.learn() }, pathText().next)
        : h('button', { class: 'primary big', onclick: () => this.exerciseStep(id, ex) }, L.retry));
    };
    const offUp = this.inputs.onOff((m) => piano.release(m));
    const off = this.inputs.on((m) => {
      if (over) return;
      piano.press(m);
      let k = left.indexOf(m);
      if (k < 0) k = left.findIndex((x) => x % 12 === m % 12);
      if (k < 0) {
        errors++;
        if (errors > max) finish(false); else show(true);
        piano.flash(m, 'bad');
        return;
      }
      left.splice(k, 1);
      if (!left.length) {
        i++;
        if (i >= ex.notes.length) { finish(true); piano.flash(m, 'ok'); return; }
        left = [...ex.notes[i]];
      }
      show();
      piano.flash(m, 'ok');
    });
    this.cleanup.push(off, offUp);
    show();
  }

  private openPiece(id: string, p: Piece, range: [number, number] | null) {
    this.pathStep = id;
    this.pendingPassage = range;
    this.practice(p);
    this.root.querySelector('main')?.prepend(h('button', { class: 'ghost', onclick: () => { markLater(id); this.learn(); } }, pathText().later));
  }

  private importStep(id: string) {
    this.view = () => this.importStep(id);
    const L = pathText();
    const desktop = !!(window as unknown as { noteoDesktop?: { omr?: unknown } }).noteoDesktop?.omr;
    this.shell('piece', h('div', { class: 'page narrow' },
      h('h2', {}, L.impTitle), h('p', {}, L.impText), desktop ? null : h('p', { class: 'dim' }, L.web),
      h('div', { class: 'row' },
        h('button', { class: 'primary big', onclick: () => importSheet((n, b) => void this.onFile(n, b)) }, L.mine),
        loadJourney().builtin ? null : h('button', { class: 'ghost', onclick: () => { chooseBuiltin(this.starter().id); this.learn(); } }, L.builtin),
        h('button', { class: 'ghost', onclick: () => { markLater(id); this.learn(); } }, L.skip))));
  }

  private async onFile(name: string, bytes: Uint8Array) {
    try {
      if (/\.pdf$/i.test(name)) await this.importPdf(name, bytes);
      else this.importFile(name, bytes);
    } catch (e) { this.toast(t('lib.error', { msg: (e as Error).message }), 'bad', 6000); }
  }

  /** Levels prototype: 4 mini-game levels on a small tiered map. */
  levels() { this.view = () => this.levels(); this.shell('levels', levelsScreen((x) => this.award(x), () => this.levels(), this.inputs)); }

  /** Games section: intervals, scales, chord memory, Chord Runner. */
  videos() { this.view = () => this.videos(); this.shell('videos', videosScreen()); }
  games() { this.view = () => this.games(); this.shell('games', gamesScreen(this.inputs, (x) => this.award(x), () => this.games())); }

  private award(xp: number) {
    addDailyXp(today(), xp);
    const r = addXp(this.profile, xp);
    this.profile = r.profile;
    if (r.rankUp) { this.toast(t('rank.up', { rank: this.rankName(r.rankUp) }), 'good', 5000); void sayClips(['rankup_' + r.rankUp.id], t('rank.up', { rank: this.rankName(r.rankUp) })); }
    this.save();
  }

  // ---------------------------------------------------------------- onboarding
  onboarding() {
    this.leave();
    clear(this.root);
    let name = this.profile.name === 'Player' ? '' : this.profile.name;
    let lang: Lang = this.profile.lang;
    let level: 'new' | 'some' | 'intermediate' | 'advanced' = 'new';
    let input = this.settings.input;
    let mode: 'adult' | 'kid' = this.settings.mode;
    let avatar = this.profile.avatar || 'noto';
    const AV_LABEL = { en: 'Pick your avatar', fr: 'Choisis ton avatar', es: 'Elige tu avatar' };
    const draw = () => {
      setLang(lang);
      clear(this.root);
      const card = h('div', { class: 'onboard' },
        h('div', { class: 'ob-hero' }, homeMascot()), h('h1', {}, t('ob.title')), h('p', { class: 'dim' }, t('tagline')),
        h('label', {}, t('ob.lang')),
        h('div', { class: 'row' }, ...(['en', 'fr', 'es'] as Lang[]).map((l) => h('button', { class: 'pill' + (lang === l ? ' on' : ''), onclick: () => { lang = l; draw(); } }, { en: 'English', fr: 'Français', es: 'Español' }[l]))),
        h('label', {}, AV_LABEL[lang]),
        avatarPicker(avatar, lang, (id) => { avatar = id; }),
        h('label', {}, t('ob.name')),
        h('input', { type: 'text', value: name, maxlength: 24, oninput: (e: Event) => { name = (e.target as HTMLInputElement).value; } }),
        h('label', {}, t('ob.level')),
        h('div', { class: 'grid2' }, ...(['new', 'intermediate', 'advanced'] as const).map((k) =>
          h('button', { class: 'choice' + (level === k ? ' on' : ''), onclick: () => { level = k; draw(); } }, h('b', {}, tierText().tiers[tierOf(k)]), h('span', {}, tierText().desc[tierOf(k)])))),
        h('label', {}, t('set.mode')),
        h('div', { class: 'row' }, ...(['adult', 'kid'] as const).map((k) => h('button', { class: 'pill' + (mode === k ? ' on' : ''), onclick: () => { mode = k; draw(); } }, t('set.mode.' + k)))),
        h('label', {}, t('ob.input')),
        h('div', { class: 'row' }, ...(['midi', 'mic', 'keyboard'] as const).map((k) => h('button', { class: 'pill' + (input === k ? ' on' : ''), onclick: () => { input = k; draw(); } }, t('in.' + k)))),
        h('button', { class: 'primary big', onclick: () => {
          setTier(tierOf(level));
          this.profile = placementProfile(level, { ...newProfile(), name: name.trim() || 'Player', lang, avatar });
          this.settings = { ...this.settings, input, mode, showNames: mode === 'kid' ? true : this.settings.showNames, onboarded: true };
          this.applyMode();
          this.save();
          void this.inputs.setKind(input, this.settings.midiDeviceId);
          this.home();
        } }, t('ob.start')));
      this.root.append(card);
    };
    draw();
  }

  // ---------------------------------------------------------------- home
  home() {
    this.profile = touchStreak(this.profile, today()); this.save();
    this.learn();
  }

  private gateText(r: RankDef): string {
    if (!r.gate) return '';
    const gp = gateProgress(r.gate, this.profile);
    let s = t('rank.req', { n: r.gate.pieces, d: r.gate.minDifficulty }) + ` (${t('rank.have', { a: gp.have, b: gp.need })})`;
    if (r.gate.extra) s += ' ' + t('rank.req2', { n: r.gate.extra.pieces, d: r.gate.extra.minDifficulty }) + ` (${t('rank.have', { a: gp.extraHave ?? 0, b: gp.extraNeed ?? 0 })})`;
    return s;
  }

  private pieceCard(p: Piece, d = difficulty(p)) {
    const done = this.profile.mastered[p.id];
    return h('div', { class: 'card piece' },
      h('div', { class: 'ptitle' }, p.title, done ? h('span', { class: 'star' }, '★') : null),
      h('small', {}, p.composer || '—'),
      h('div', { class: 'row' },
        h('span', { class: 'chip' }, `${t('diff.' + difficultyLabel(d))} · ${d.toFixed(1)}`),
        h('span', { class: 'chip' }, keyName(p.keyFifths, p.mode)),
        h('span', { class: 'chip' }, t('intro.bars', { n: p.measures.length }))),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => this.intro(p) }, t('lib.play'))));
  }

  // ---------------------------------------------------------------- library
  library() {
    this.view = () => this.library();
    const body = h('div', { class: 'page' },
      h('div', { class: 'row between' }, h('h2', {}, t('lib.title')), h('button', { class: 'primary', onclick: () => importSheet((n, b) => void this.onFile(n, b)) }, '＋ ' + t('lib.import'))),
      h('p', { class: 'dim' }, t('lib.import.hint')),
      h('h3', {}, t('lib.mine')),
      this.imports.length ? h('div', { class: 'cards' }, ...this.imports.map((p) => h('div', {},
        this.pieceCard(p),
        // imported before the original file was kept: offer to re-import it (same piece, progress kept)
        this.legacy.has(p.id) ? h('div', { class: 'legacy' }, h('small', {}, t('lib.legacy')), h('button', { class: 'pill', onclick: () => this.reimportPick(p) }, '↻ ' + t('lib.reimport'))) : '',
        h('button', { class: 'ghost', onclick: () => { this.imports = this.imports.filter((x) => x.id !== p.id); saveImports(this.imports); void deleteSource(p.id); this.library(); } }, t('lib.remove'))))) : h('p', { class: 'dim' }, t('lib.empty')),
      h('h3', {}, t('lib.builtin')),
      h('div', { class: 'cards' }, ...LIBRARY.map((p) => this.pieceCard(p))));
    this.shell('library', body);
  }

  /** PDF score -> playable piece through Audiveris (desktop app); falls back to just showing the PDF. */
  async importPdf(name: string, data: Uint8Array) {
    const base = name.replace(/\.[^.]+$/, '');
    type Part = { sheets: [number, number]; name: string; data: Uint8Array };
    type Progress = { id: number; phase: 'start' | 'recognition' | 'export'; page: number; total: number };
    const desk = (window as unknown as { noteoDesktop?: {
      omr?: (b: Uint8Array) => Promise<{ parts: Part[]; skipped: number[]; total: number }>;
      omrCancel?: (id: number) => Promise<boolean>;
      onOmrProgress?: (cb: (p: Progress) => void) => () => void;
    } }).noteoDesktop;
    if (!desk?.omr) { this.openPdf(base, data); return; }
    // progress panel with cancel (the job id arrives with the first progress event)
    let jobId: number | null = null;
    const label = h('span', {}, '🎼 ' + t('lib.omr', { name: base }));
    const fill = h('div', { class: 'omrfill' });
    const cancel = h('button', { class: 'ghost', onclick: () => { if (jobId !== null) { void desk.omrCancel?.(jobId); cancel.setAttribute('disabled', ''); } } }, t('lib.omrcancel'));
    const panel = h('div', { class: 'omrpanel', role: 'status' }, label, h('div', { class: 'omrtrack' }, fill), cancel);
    document.body.append(panel);
    const off = desk.onOmrProgress?.((p) => {
      if (jobId === null) jobId = p.id;
      if (p.id !== jobId || !p.total) return;
      label.textContent = '🎼 ' + t(p.phase === 'export' ? 'lib.omrrecover' : 'lib.omrpage', { page: p.page, total: p.total });
      fill.style.width = Math.round((p.page / p.total) * 100) + '%';
    });
    try {
      const r = await desk.omr(data);
      // the recognised pages are kept as the source, so the piece can be rebuilt as the importers improve
      const src: PieceSource = { kind: 'pdf', name, parts: r.parts.map((p) => ({ sheets: p.sheets, name: p.name, data: new Uint8Array(p.data) })), skipped: r.skipped };
      // includes repair of recognition errors in rhythm (missed beams, tuplets, dots)
      const { piece: built, repaired } = buildPiece(src, base);
      const piece = this.addImport(built, base, src);
      const notes: string[] = [];
      if (r.skipped.length) notes.push(t('lib.omrskip', { list: r.skipped.join(', ') }));
      if (repaired.length) notes.push(t('lib.omrfixed', { n: repaired.length }));
      const bad = piece.suspect;
      if (bad?.length) notes.push(t('lib.omrbad', { n: bad.length, list: bad.slice(0, 8).map((x) => x + 1).join(', ') }));
      if (notes.length) this.toast(notes.join(' '), 'bad', 15000);
    } catch (e) {
      // no silent fallback: say what went wrong (the PDF is not opened as a plain document)
      const msg = String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '');
      this.toast(/cancelled/i.test(msg) ? t('lib.omrcancelled') : t('lib.omrfail', { msg }), 'bad', 15000);
    } finally {
      off?.();
      panel.remove();
    }
  }

  /** Built-in PDF reader: the document is shown full screen in Chromium's own viewer (zoom, search, page thumbnails, print). */
  openPdf(title: string, data: Uint8Array) {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/pdf' }));
    const shut = () => { URL.revokeObjectURL(url); box.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); };
    const box = h('div', { class: 'pdfreader' },
      h('div', { class: 'pdfbar' }, h('b', {}, '📄 ' + title), h('button', { class: 'primary', onclick: shut }, '✕ ' + t('common.close'))),
      h('iframe', { src: url, title }));
    document.body.append(box);
    document.addEventListener('keydown', onKey);
  }

  importFile(name: string, data: Uint8Array) {
    const base = name.replace(/\.[^.]+$/, '');
    if (/\.pdf$/i.test(name)) { this.openPdf(base, data); return; }
    const src: PieceSource = { kind: kindOf(name) ?? 'xml', name, data };
    this.addImport(buildPiece(src, base).piece, base, src);
  }

  /** Adds an imported piece to the library (saved, with its original file) and shows the library. */
  addImport(parsed: Piece, base: string, src?: PieceSource): Piece {
    const piece = { ...parsed, id: 'imp-' + Date.now().toString(36), title: parsed.title && parsed.title !== 'Untitled' ? parsed.title : base, musicXml: undefined };
    this.imports = [piece, ...this.imports];
    saveImports(this.imports);
    if (src) void saveSource(piece.id, src);
    this.pathTab = 'piece';
    this.learn();
    this.toast(`✓ ${piece.title}`, 'good');
    return piece;
  }

  /** Imports saved before the original file was kept (they cannot be rebuilt automatically). */
  legacy = new Set<string>();

  /**
   * Rebuilds saved imports that predate the current importers from their kept original file, so they
   * gain the new notation (dynamics, pedal, clefs, rhythm repair). Id and title stay: progress is kept.
   */
  async upgradeImports() {
    let changed = false;
    for (const p of [...this.imports]) {
      if ((p.schemaVersion ?? 1) >= SCHEMA_VERSION) continue;
      const src = await loadSource(p.id);
      if (!src) { this.legacy.add(p.id); continue; }
      try {
        const fresh = buildPiece(src, p.title).piece;
        this.imports = this.imports.map((x) => (x.id === p.id ? { ...fresh, id: p.id, title: p.title, musicXml: undefined } : x));
        changed = true;
      } catch { this.legacy.add(p.id); }
    }
    if (changed) saveImports(this.imports);
    if (changed || this.legacy.size) this.view?.();
  }

  /** Re-import an old piece from its file: same id (progress kept), new notation, original file kept. */
  reimportPick(p: Piece) {
    const input = h('input', { type: 'file', accept: '.mid,.midi,.xml,.musicxml,.mxl', onchange: async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      try {
        const kind = kindOf(f.name);
        if (!kind) throw new Error(t('lib.reimportType'));
        const src: PieceSource = { kind, name: f.name, data: new Uint8Array(await f.arrayBuffer()) };
        const fresh = buildPiece(src, p.title).piece;
        this.imports = this.imports.map((x) => (x.id === p.id ? { ...fresh, id: p.id, title: p.title, musicXml: undefined } : x));
        saveImports(this.imports);
        await saveSource(p.id, src);
        this.legacy.delete(p.id);
        this.library();
        this.toast(`✓ ${p.title}`, 'good');
      } catch (ex) { this.toast(t('lib.error', { msg: (ex as Error).message }), 'bad', 6000); }
    } });
    input.click();
  }

  // ---------------------------------------------------------------- piece intro
  intro(p: Piece) {
    this.view = () => this.intro(p);
    const d = difficulty(p);
    const acc = p.keyFifths === 0 ? t('intro.none') : p.keyFifths > 0 ? t('intro.sharps', { n: p.keyFifths }) : t('intro.flats', { n: -p.keyFifths });
    const key = keyName(p.keyFifths, p.mode);
    const speech = t(p.composer ? 'intro.say' : 'intro.say.anon', { title: p.title, composer: p.composer, key: spokenKey(key), num: p.timeSig[0], den: p.timeSig[1], bpm: p.bpm, acc });
    const playIntro = () => {
      if (getLang() === 'en') {
        const clip = englishScaleClip(p.keyFifths, p.mode);
        if (clip) void sayClips([clip], '');
      } else {
        void sayClips(['intro'], speech);
      }
    };
    const row = (k: string, v: string) => h('div', { class: 'kv' }, h('span', {}, t(k)), h('b', {}, v));
    const body = h('div', { class: 'page narrow' },
      h('button', { class: 'ghost', onclick: () => this.library() }, '← ' + t('common.back')),
      h('div', { class: 'card' },
        h('h2', {}, p.title), h('p', { class: 'dim' }, p.composer || ''),
        row('intro.key', key), row('intro.time', `${p.timeSig[0]}/${p.timeSig[1]}`), row('intro.tempo', `${p.bpm} BPM`), row('intro.acc', acc), row('intro.diff', `${t('diff.' + difficultyLabel(d))} (${d.toFixed(1)})`),
        h('div', { class: 'row' },
          h('button', { class: 'primary', onclick: () => this.warmup(p) }, t('intro.warm')),
          h('button', { class: 'ghost', onclick: () => this.practice(p) }, t('intro.skip')),
          h('button', { class: 'ghost', onclick: playIntro }, '🔊 ' + t('intro.listen')))));
    this.shell('library', body);
    const introTimer = window.setTimeout(playIntro, 250);
    this.cleanup.push(() => window.clearTimeout(introTimer));
  }

  // ---------------------------------------------------------------- warm-up
  warmup(p: Piece, done: () => void = () => this.practice(p), section = 'library') {
    this.view = () => this.warmup(p, done, section);
    const scale = scaleNotes(p.keyFifths, p.mode);
    const sname = scaleName(p.keyFifths, p.mode);
    const w = new ScaleWarmup(scale, 3);
    const msg = h('p', { class: 'msg' });
    const att = h('div', { class: 'chip' });
    const dots = h('div', { class: 'dots' }, ...scale.map(() => h('i', {})));
    const holder = h('div', {});
    const body = h('div', { class: 'page narrow' }, h('h2', {}, t('warm.title', { scale: sname })), msg, att, dots, holder,
      h('button', { class: 'ghost', onclick: () => { stopSpeaking(); done(); } }, t('warm.skip')));
    this.shell(section, body);
    const piano = new PianoView(holder, 21, 108, (m) => this.inputs.emit(m), 88, (m) => this.inputs.release(m));
    piano.setHandsEnabled(this.settings.showHands);
    const wfing = assignFingering(scale.map((m, i) => ({ id: i, midi: m, start: i })), 'R');
    const wHand = (i: number, pressed: boolean) => piano.setHand('R', [{ midi: scale[i], finger: wfing.get(i) ?? 3 }], pressed);
    const first = noteName(scale[0] % 12, p.keyFifths);
    const setDots = (n: number) => [...dots.children].forEach((d, i) => d.className = i < n ? 'on' : '');
    const prompt = () => { msg.textContent = t('warm.prompt', { scale: sname, note: first, n: 3 }); att.textContent = t('warm.attempt', { a: w.attempt, n: 3 }); piano.clear(); setDots(0); wHand(0, false); };
    prompt();
    if (getLang() !== 'en') {
      void sayClips(['warm_prompt'], t('warm.prompt', { scale: sname, note: first, n: 3 }));
    }
    const names = (m: number) => noteName(m % 12, p.keyFifths);
    const demo = async () => {
      msg.textContent = t('warm.demo'); void sayClips(['warm_demo'], t('warm.demo'));
      for (let i = 0; i < scale.length; i++) {
        await new Promise((r) => setTimeout(r, 520));
        if (!document.body.contains(holder)) return;
        piano.clear(); piano.mark([scale[i]], 'demo'); setDots(i + 1); playNote(scale[i], 0, 0.5); wHand(i, true);
      }
      await new Promise((r) => setTimeout(r, 600));
      piano.clear(); setDots(0); wHand(0, false); w.demoFinished();
      msg.textContent = t('warm.replay'); att.textContent = ''; void sayClips(['warm_replay'], t('warm.replay'));
    };
    const offUp = this.inputs.onOff((m) => piano.release(m));
    this.cleanup.push(offUp);
    const off = this.inputs.on((m) => {
      piano.press(m);
      const ev = w.press(m);
      if (ev.type === 'ok') { piano.flash(m, 'ok'); setDots((ev.index ?? 0) + 1); }
      else if (ev.type === 'complete') {
        piano.flash(m, 'ok'); setDots(scale.length); msg.textContent = t('warm.done'); void sayClips(['warm_done'], t('warm.done'));
        this.profile = { ...this.profile, warmups: this.profile.warmups + 1 };
        this.award(xpForWarmup(w.failedAttempts.length === 0));
        setTimeout(done, 1400);
      } else if (ev.type === 'attemptFailed') {
        piano.flash(m, 'bad');
        const text = t('warm.wrong', { exp: names(ev.expected!), got: names(ev.played!), first });
        msg.textContent = text; setDots(0); att.textContent = t('warm.attempt', { a: Math.min(w.attempt, 3), n: 3 });
        void sayClips(['warm_wrong'], text);
      } else if (ev.type === 'demoStart') { piano.flash(m, 'bad'); void demo(); }
    });
    this.cleanup.push(off);
  }

  // ---------------------------------------------------------------- practice
  practice(p: Piece) {
    const pathId = this.pathStep, pathRange = this.pendingPassage;
    this.pathStep = null;
    this.view = pathId ? () => this.openPiece(pathId, p, pathRange) : () => this.practice(p);
    const rank = computeRank(this.profile);
    const assist = assistFor(rank.id);
    const ps = new PracticeSession(p, assist);
    ps.slowOpts = this.settings.slowRetry ? { after: this.settings.slowAfter, pct: this.settings.slowPct } : undefined;
    ps.setSize(4);
    if (this.pendingPassage) { ps.setCustom(this.pendingPassage[0], this.pendingPassage[1]); this.pendingPassage = null; }
    const piece = p;
    const d = difficulty(p);
    let layout: Layout | null = null;
    let results: Map<number, import('../core/evaluator').NoteStatus> | undefined;
    let expectedNow = new Set<number>();
    let playhead: number | null = null;
    let running = false;
    let playedEvents: { midi: number; time: number; velocity?: number }[] = [];
    let t0 = 0;
    let wait: ReturnType<PracticeSession['makeWait']> | null = null;
    let showHandsAt: (beat: number, play: boolean) => void = () => undefined;
    let showIdle: () => void = () => undefined;
    let handsForMidisRef: (set: Set<number>) => void = () => undefined;
    let timers: number[] = [];
    const PRESETSPASS = 0.8;
    let sel: number | null = null;
    let showNames = this.settings.showNames || assist.showNoteNames;
    let metro = this.settings.metronome && assist.metronome;

    const canvas = h('canvas', { class: 'staff' });
    const spacer = h('div', { class: 'spacer' });
    // engraved (Verovio) view; the canvas stays as fallback, for kids' mode (coloured letters) and while Verovio loads
    const engraved = new EngravedScore();
    let useEngraved = this.settings.engraver !== 'classic' && this.settings.mode !== 'kid';
    let engravedState: 'idle' | 'loading' | 'ready' = 'idle';
    let lastFocusMeasure = -1;
    const wrap = h('div', { class: 'staffwrap' }, spacer, canvas, engraved.el);
    let lastFocusRow = -1;
    let scrollRaf = 0;
    wrap.addEventListener('scroll', () => { if (!scrollRaf) scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; drawStaff(); }); });
    const info = h('div', { class: 'info' });
    const fb = h('div', { class: 'feedback' });
    const planEl = h('div', { class: 'plan' });
    const sizeBar = h('div', { class: 'row' });
    const bpmLabel = h('b', {});
    // vertical fader: the piece's own tempo at the centre, up = faster, down = slower
    const fader = tempoFader({
      original: piece.bpm, value: ps.targetBpm, originalText: t('prac.original'),
      label: (b, pct) => `${b} BPM · ${pct}%`,
      onInput: (v) => { if (!running && listening === 'none') { ps.setBpm(v); refresh(); } },
      onChange: (v) => {
        if (listening !== 'none') { ps.setBpm(v); refresh(); retimeListen(); }
        else if (running) { stop(); ps.setBpm(v); refresh(); setTimeout(() => start(), 60); }
      },
    });
    const bpmInput = fader.el;
    const METRO_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 21h7l-2-16h-3z"/><path d="M12 15l4.5-8"/><circle cx="16.8" cy="6.4" r="1.2" fill="currentColor"/><path d="M9.6 17h4.8"/></svg>';
    const tempoPop = h('div', { class: 'tempopop hidden' });
    const tempoBtn = h('button', { class: 'metrobtn', type: 'button', 'aria-haspopup': 'true', title: t('prac.tempoBtn'), onclick: (e: Event) => { e.stopPropagation(); const open = tempoPop.classList.toggle('hidden') === false; tempoBtn.classList.toggle('on', open); tempoBtn.setAttribute('aria-expanded', String(open)); } });
    tempoBtn.innerHTML = METRO_SVG + '<span>' + t('prac.tempoBtn') + '</span>';
    tempoPop.addEventListener('click', (e) => e.stopPropagation());
    const closePop = () => { tempoPop.classList.add('hidden'); tempoBtn.classList.remove('on'); };
    document.addEventListener('click', closePop);
    const playBtn = h('button', { class: 'primary big', onclick: () => (running ? stop() : start()) });
    const pianoHolder = h('div', {});

    const label = (r: { firstMeasure: number; lastMeasure: number }) => (r.firstMeasure === r.lastMeasure ? `${t('lbl.bar')} ${piece.measures[r.firstMeasure].number}` : `${t('lbl.bars')} ${piece.measures[r.firstMeasure].number}–${piece.measures[r.lastMeasure].number}`);
    const stepLabel = () => {
      const s = ps.step; const reg = ps.region;
      if (ps.focus) return label(reg);
      if (s.chunkIds.length > 1 && s.startBeat === ps.chunks[0].startBeat && s.chunkIds.length > 2) return t('lbl.start', { x: label({ firstMeasure: reg.firstMeasure, lastMeasure: reg.lastMeasure }).toLowerCase() });
      return label(reg);
    };

    const sizes: { v: ChunkSize | 'custom'; k: string; n?: number }[] = [
      { v: 'auto', k: 'prac.auto' }, { v: 0.5, k: 'prac.half' }, { v: 1, k: 'prac.bars', n: 1 }, { v: 2, k: 'prac.bars', n: 2 }, { v: 3, k: 'prac.bars', n: 3 }, { v: 4, k: 'prac.bars', n: 4 }, { v: 'custom', k: 'prac.custom' },
    ];
    let customMode = false;

    const drawEngraved = (w: number): boolean => {
      if (!useEngraved) { wrap.classList.remove('engraved'); engraved.el.hidden = true; return false; }
      if (engravedState === 'idle') {
        engravedState = 'loading';
        engraved.render(piece, w)
          .then(() => { engravedState = 'ready'; drawStaff(); })
          .catch((err) => { console.warn('Verovio unavailable, using the classic score view', err); useEngraved = false; engravedState = 'idle'; drawStaff(); });
      }
      if (engravedState !== 'ready') return false;
      wrap.classList.add('engraved');
      engraved.el.hidden = false;
      wrap.style.height = Math.min(Math.round(window.innerHeight * 0.55), Math.max(260, engraved.el.scrollHeight + 14)) + 'px';
      const reg = ps.region;
      engraved.update({ highlight: { startBeat: reg.startBeat, endBeat: reg.endBeat }, results, expectedNow, hand: ps.hand, playhead });
      const firstM = Math.max(0, piece.measures.findIndex((m) => m.start + m.length > reg.startBeat + 1e-9));
      if (firstM !== lastFocusMeasure) {
        lastFocusMeasure = firstM;
        const top = engraved.measureTop(firstM);
        if (top !== null) wrap.scrollTop = Math.max(0, top - 8);
      }
      if (!running && listening === 'none') showIdle();
      return true;
    };
    const drawStaff = () => {
      void document.fonts?.load('40px Bravura');
      const reg = ps.region;
      const w = Math.max(520, wrap.clientWidth - 16 || 900);
      if (drawEngraved(w)) return;
      const sp = 8.5;
      const per = perRowFor(w, sp, piece);
      const rows = rowCountOf(piece, w, sp, per);
      const probe = renderStaff(canvas, piece, { width: w, sp, measuresPerRow: per, viewH: 10 });
      spacer.style.height = probe.totalHeight + 'px';
      const viewH = Math.min(probe.totalHeight, probe.rowH * 2 + 6);
      wrap.style.height = viewH + 'px';
      const firstM = Math.max(0, piece.measures.findIndex((m) => m.start + m.length > reg.startBeat + 1e-9));
      const focusRow = Math.floor(Math.floor(firstM / per) / 2) * 2; // page by two lines
      if (focusRow !== lastFocusRow && rows > 0) {
        lastFocusRow = focusRow;
        wrap.scrollTop = Math.max(0, probe.headerH + focusRow * probe.rowH - 2);
      }
      const viewTop = wrap.scrollTop;
      canvas.style.top = viewTop + 'px';
      layout = renderStaff(canvas, piece, { width: w, sp, measuresPerRow: per, viewTop, viewH, highlight: { startBeat: reg.startBeat, endBeat: reg.endBeat }, results, expectedNow, showNames: showNames && piece.notes.length / Math.max(1, piece.measures.length) < 14, hand: ps.hand, playhead, colorNotes: this.settings.mode === 'kid', solfege: getLang() !== 'en' });
      if (!running && listening === 'none') showIdle();
    };
    const refresh = () => {
      const reg = ps.region;
      bpmLabel.textContent = `${ps.bpm} BPM (${t('prac.tempo', { pct: Math.round(ps.loop.tempoPct * 100) })})`;
      playBtn.textContent = running ? `■ ${t('prac.stop')}` : `▶ ${t('prac.play')}`;
      sizeBar.replaceChildren(...sizes.map((s) => {
        const on = s.v === 'custom' ? customMode : !customMode && ps.size === s.v;
        const tag = s.v === ps.suggestedSize && !customMode && ps.size === 'auto' ? ` (${t('prac.suggested')})` : '';
        return h('button', { class: 'pill' + (on ? ' on' : ''), onclick: () => {
          if (running) return;
          if (s.v === 'custom') { customMode = true; sel = null; fb.textContent = t('prac.selecthint'); }
          else { customMode = false; ps.setSize(s.v as ChunkSize); results = undefined; }
          refresh();
        } }, s.k === 'prac.bars' ? t('prac.bars', { n: s.n! }) : t(s.k), s.v === 'auto' ? tag : '');
      }));
      info.replaceChildren(
        h('div', { class: 'row' }, h('span', { class: 'chip' }, t('prac.step', { i: ps.stepIdx + 1, n: ps.plan.length })),
          h('b', {}, (ps.focus ? '🔁 ' : '') + stepLabel()), h('span', { class: 'chip' }, t('prac.attempt', { n: ps.loop.attempt + 1 })),
          h('span', { class: 'chip' }, t('prac.passes', { a: ps.loop.consecutive, b: ps.loop.passesRequired }))));
      planEl.replaceChildren(...ps.plan.map((s, i) => h('i', { class: i < ps.stepIdx ? 'done' : i === ps.stepIdx ? 'now' : '' })));
      drawStaff();
    };

    const stop = () => {
      running = false; timers.forEach(clearTimeout); timers = []; playhead = null; expectedNow = new Set(); piano.clear();
      wait = null; refresh();
    };

    const finishAttempt = (report: EvalReport) => {
      running = false; playhead = null; expectedNow = new Set(); piano.clear();
      results = resultsMap(report.results);
      if (report.results.length) {
        // expression: dynamics (relative loudness of sections) and pedal marks, when the input can tell
        const reg0 = ps.region;
        report.expression = {
          dynamics: judgeDynamics(piece, report.results),
          pedal: this.settings.input === 'mic' ? null : judgePedal(piece, pedalEvents, { bpm: ps.bpm, t0, regionStartBeat: reg0.startBeat, regionEndBeat: reg0.endBeat }),
        };
      }
      const played = ps.region, bothHands = ps.hand === 'both';
      const out = ps.submit(report);
      // a passage counts once it is played through with both hands
      if (pathId && pathRange && bothHands && (out.pieceDone || (report.passed && played.firstMeasure <= pathRange[0] && played.lastMeasure >= pathRange[1]))) markPassed(pathId);
      const reg = ps.region;
      const tempoPct = ps.bpm / Math.max(1, ps.targetBpm);
      const bars = (reg.endBeat - reg.startBeat) / piece.measures[0].length;
      const xp = xpForAttempt({ difficulty: d, passed: report.passed, overall: report.overall, bars, tempoPct, streak: this.profile.streak });
      this.profile = { ...this.profile, passages: this.profile.passages + (out.stepDone ? 1 : 0) };
      this.award(xp);
      const lines: string[] = [];
      for (const f of report.faults.slice(0, 4)) {
        const nm = noteName(f.expectedMidi % 12, piece.keyFifths);
        const vars = { m: piece.measures[f.measure].number, b: (Math.round(f.beatInMeasure * 100) / 100 + 1).toString(), note: nm, got: f.playedMidi !== undefined ? noteName(f.playedMidi % 12, piece.keyFifths) : '', ms: Math.round(Math.abs(f.deltaMs ?? 0)) };
        lines.push(t('fb.' + f.kind, vars));
      }
      for (const f of report.expression?.dynamics?.faults.slice(0, 2) ?? []) lines.push(t(f.issue === 'louder' ? 'fb.dynLouder' : 'fb.dynSofter', { m: piece.measures[f.measure].number, lvl: f.level, than: f.than }));
      for (const f of report.expression?.pedal?.faults.slice(0, 2) ?? []) lines.push(t(f.issue === 'missing' ? 'fb.pedalMissing' : 'fb.pedalChange', { m: piece.measures[f.measure].number }));
      if (report.extras.length) lines.push(t('fb.extra', { n: report.extras.length }));
      if (report.trend !== 'steady') lines.push(t('fb.' + report.trend));
      const head = report.passed && report.faults.length === 0 ? t('res.perfect') : report.passed ? t('res.passed') : t('res.failed');
      const loopMsg = t('loop.' + out.message);
      const pct = (x: number) => Math.round(x * 100) + '%';
      fb.replaceChildren(
        h('div', { class: 'scores' }, h('div', {}, h('small', {}, t('res.pitch')), h('b', {}, pct(report.pitchAccuracy))), h('div', {}, h('small', {}, t('res.rhythm')), h('b', {}, pct(report.rhythmScore))),
          ...(report.expression?.dynamics ? [h('div', {}, h('small', {}, t('res.dyn')), h('b', {}, pct(report.expression.dynamics.score)))] : []),
          ...(report.expression?.pedal ? [h('div', {}, h('small', {}, t('res.pedal')), h('b', {}, pct(report.expression.pedal.score)))] : []), h('div', {}, h('small', {}, t('res.overall')), h('b', {}, pct(report.overall))), h('div', { class: 'xp' }, t('res.xp', { n: xp }))),
        h('p', { class: report.passed ? 'good' : 'bad' }, head + ' ' + loopMsg),
        h('ul', {}, ...lines.map((l) => h('li', {}, l))),
        h('p', { class: 'focus' }, out.focusStarted ? '🔁 ' + t('fb.focus', { a: piece.measures[out.focusStarted.firstMeasure].number, b: piece.measures[out.focusStarted.lastMeasure].number }) : ''));
      if (this.settings.mode === 'kid' && report.passed) {
        const fx = h('div', { class: 'kidfx' }, h('div', {}, h('b', {}, t('kid.bravo')), h('div', { class: 'stars' }, report.faults.length === 0 ? '⭐⭐⭐' : '⭐⭐')));
        document.body.append(fx); setTimeout(() => fx.remove(), 1700);
      }
      {
        const ids = [report.passed && report.faults.length === 0 ? 'res_perfect' : report.passed ? 'res_passed' : 'res_failed', 'loop_' + out.message];
        if (out.focusStarted) {
          const a = piece.measures[out.focusStarted.firstMeasure].number, b2 = piece.measures[out.focusStarted.lastMeasure].number;
          ids.push(a === b2 ? 'focus_one' : 'focus_prefix', 'n_' + a); if (a !== b2) ids.push('focus_to', 'n_' + b2);
        }
        void sayClips(ids, `${head} ${loopMsg}${out.focusStarted ? ' ' + t('fb.focus', { a: piece.measures[out.focusStarted.firstMeasure].number, b: piece.measures[out.focusStarted.lastMeasure].number }) : ''}`);
      }
      if (out.pieceDone && !pathRange) {
        const acc = ps.averageScore;
        const mp = masterPiece(this.profile, piece.id, { title: piece.title, difficulty: d, date: today(), accuracy: acc });
        this.profile = mp.profile;
        this.award(mp.xp);
        fb.append(h('p', { class: 'good big' }, '★ ' + t('prac.finished') + ' ' + t('res.xp', { n: mp.xp })));
        void sayClips(['prac_finished'], t('prac.finished'));
      }
      if (pathId) {
        const stepDone = pathRange ? loadJourney().passed.includes(pathId) : out.pieceDone;
        if (stepDone) fb.append(h('button', { class: 'primary big', onclick: () => this.learn() }, pathText().next));
        else if (!report.passed) fb.append(
          h('button', { class: 'pill', onclick: () => { ps.setBpm(Math.round(ps.bpm * 0.75)); results = undefined; refresh(); } }, pathText().slow),
          h('button', { class: 'pill', onclick: () => { ps.hand = 1; results = undefined; refresh(); } }, { en: 'Right hand only', fr: 'Main droite seule', es: 'Solo mano derecha' }[getLang() as 'en' | 'fr' | 'es']));
        else if (ps.hand !== 'both') fb.append(h('button', { class: 'pill', onclick: () => { ps.hand = 'both'; results = undefined; refresh(); } }, { en: 'Both hands', fr: 'Les deux mains', es: 'Las dos manos' }[getLang() as 'en' | 'fr' | 'es']));
      }
      refresh();
    };

    const start = () => {
      audio();
      stopSpeaking();
      const reg = ps.region;
      results = undefined; fb.textContent = '';
      running = true; playedEvents = []; pedalEvents = [{ time: performance.now(), down: pedalNow }];
      const spb = 60000 / ps.bpm;
      const unit = 4 / piece.timeSig[1];
      const beatsPerBar = piece.measures[0].length;
      const countBeats = Math.round(beatsPerBar / unit);
      refresh();
      const useWait = assist.waitMode && this.settings.input !== 'mic';
      if (useWait) {
        wait = ps.makeWait();
        expectedNow = new Set(wait.expected); piano.mark(wait.expected, 'expect'); handsForMidisRef(expectedNow); drawStaff();
        fb.textContent = t('prac.waiting');
        return;
      }
      // count-in
      const startAt = performance.now() + 150;
      for (let i = 0; i < countBeats; i++) {
        timers.push(window.setTimeout(() => { click(0, i === 0); fb.textContent = i === countBeats - 1 ? t('prac.go') : `${countBeats - i}`; }, startAt - performance.now() + i * unit * spb));
      }
      t0 = startAt + countBeats * unit * spb;
      const regionMs = (reg.endBeat - reg.startBeat) * spb;
      // metronome during the passage
      for (let b = 0; b < (reg.endBeat - reg.startBeat) / unit; b++) timers.push(window.setTimeout(() => { if (metro) click(0, (reg.startBeat + b * unit) % beatsPerBar < 1e-6); }, t0 + b * unit * spb - performance.now()));
      // playhead
      const tick = () => {
        if (!running) return;
        const now = performance.now();
        playhead = now >= t0 ? reg.startBeat + (now - t0) / spb : null;
        const exp = new Set(piece.notes.filter((n) => playhead !== null && n.start <= playhead + 0.05 && n.start + n.dur > playhead && n.start >= reg.startBeat).map((n) => n.midi));
        if (playhead !== null) { expectedNow = exp; showHandsAt(playhead, true); }
        drawStaff();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      timers.push(window.setTimeout(() => { if (!running) return; finishAttempt(ps.evaluate(playedEvents, t0)); }, t0 + regionMs + 900 - performance.now()));
    };

    const piano = new PianoView(pianoHolder, 21, 108, (m) => this.inputs.emit(m), 88, (m) => this.inputs.release(m));
    piano.setHandsEnabled(this.settings.showHands);
    { const ms = piece.notes.map((n) => n.midi); if (ms.length) piano.focus(Math.min(...ms), Math.max(...ms)); }
    const fing = pieceFingering(piece.notes);
    // listen mode shows the ornaments the ear hears: a trill alternates two pitches with two different fingers
    const ornList = expandOrnaments(piece.notes).map((o, k) => {
      const id = 1e6 + k, base = o.src !== undefined ? piece.notes[o.src] : undefined;
      let f = o.src !== undefined ? fing.get(o.src) ?? 3 : 3;
      if (o.alt && base) { const d = Math.sign(o.midi - base.midi) * (o.staff === 2 ? -1 : 1); f = f + d >= 1 && f + d <= 5 ? f + d : f - d; }
      fing.set(id, f);
      return { ...o, id, measure: 0, voice: 1, staff: (o.staff ?? 1) as 1 | 2 } as typeof piece.notes[number];
    });
    const handNotesOrn = { R: ornList.filter((n) => n.staff === 1).sort((a, b) => a.start - b.start), L: ornList.filter((n) => n.staff === 2).sort((a, b) => a.start - b.start) };
    // when a note stops sounding on screen: legato holds until the next finger lands, staccato lets go early
    const endOf = (n: { start: number; dur: number; len?: number }) => n.len === undefined ? n.start + n.dur - Math.min(0.15, n.dur * 0.25) : n.len < 1 ? n.start + n.dur * n.len : n.start + n.dur + (n.len === 1 ? 0.06 : 0);
    let ornMode = false;
    const handNotes0 = { R: piece.notes.filter((n) => n.staff === 1).sort((a, b) => a.start - b.start), L: piece.notes.filter((n) => n.staff === 2).sort((a, b) => a.start - b.start) };
    const press = (n: { id: number; midi: number }): HandPress => ({ midi: n.midi, finger: fing.get(n.id) ?? 3 });
    const handVisible = (hd: 'R' | 'L') => ps.hand === 'both' || (ps.hand === 1) === (hd === 'R');
    const lastIdx = (arr: typeof piece.notes, beat: number) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid].start <= beat + 1e-9) lo = mid + 1; else hi = mid; } return lo - 1; };
    /** Hands at a point in the piece: fingers that should be down now, otherwise hovering over the next notes. */
    showHandsAt = (beat: number, play: boolean) => {
      const seen: number[] = [];
      const sh = piano.setHand.bind(piano);
      const setH = (hd: 'R' | 'L', ps2: HandPress[], pr: boolean) => { ps2.forEach((q) => seen.push(q.midi)); sh(hd, ps2, pr); };
      if (!piano.handsOn) return;
      for (const hd of ['R', 'L'] as const) {
        if (!handVisible(hd)) { piano.setHand(hd, [], false); continue; }
        const arr = (ornMode ? handNotesOrn : handNotes0)[hd]; const i = lastIdx(arr, beat);
        const act: typeof arr = [];
        for (let j = i; j >= 0 && j > i - 12; j--) if (endOf(arr[j]) > beat + 1e-9) act.push(arr[j]); // short gap so repeated notes strike again
        if (play && act.length) { setH(hd, act.map(press), true); continue; }
        const next = arr[i + 1];
        if (!next) { if (i < 0) piano.setHand(hd, [], false); continue; }
        const grp: typeof arr = [];
        for (let j = i + 1; j < arr.length && Math.abs(arr[j].start - next.start) < 1e-6; j++) grp.push(arr[j]);
        setH(hd, grp.map(press), false);
      }
      if (seen.length) piano.focus(Math.min(...seen) - 3, Math.max(...seen) + 3);
    };
    const handsForMidis = (set: Set<number>) => {
      const r = ps.region;
      const reg = piece.notes.filter((n) => n.start >= r.startBeat - 1e-9 && n.start < r.endBeat && set.has(n.midi)).sort((a, b) => a.start - b.start);
      if (!reg.length) return;
      showHandsAt(reg[0].start - 1e-3, false);
    };
    handsForMidisRef = handsForMidis;
    showIdle = () => showHandsAt(ps.region.startBeat - 1e-3, false);
    const offUp = this.inputs.onOff((m) => piano.release(m));
    this.cleanup.push(offUp);
    const off = this.inputs.on((m, time, vel) => {
      piano.press(m);
      if (!running) return;
      if (wait) {
        const r = wait.press(m);
        if (!r.correct) piano.flash(m, 'bad');
        if (r.advanced) {
          if (r.done) {
            const acc = Math.max(0, 1 - wait.mistakes / Math.max(1, wait.total + wait.mistakes));
            const rep = { results: [], extras: [], pitchAccuracy: acc, rhythmScore: 1, overall: acc, avgAbsDeltaMs: 0, driftMsPerBeat: 0, trend: 'steady' as const, faults: [], faultMeasures: [], passed: acc >= PRESETSPASS } as EvalReport;
            wait = null; finishAttempt(rep);
          } else { expectedNow = new Set(wait.expected); piano.clear(); piano.mark(wait.expected, 'expect'); handsForMidisRef(expectedNow); drawStaff(); }
        }
        return;
      }
      playedEvents.push({ midi: m, time, velocity: vel });
    });
    // sustain pedal during the attempt (MIDI CC64, or the space bar), for judging the pedal marks
    let pedalNow = false;
    let pedalEvents: { time: number; down: boolean }[] = [];
    const offPedal = this.inputs.onPedal((d) => { pedalNow = d; if (running) pedalEvents.push({ time: performance.now(), down: d }); });
    this.cleanup.push(offPedal);

    canvas.addEventListener('click', (e) => {
      if (running || !layout) return;
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const hit = layout.measureRects.find((m) => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + m.h);
      if (hit) onBarClick(hit.index);
    });
    engraved.el.addEventListener('click', (e) => {
      if (running) return;
      const i = engraved.measureAt(e.target);
      if (i >= 0) onBarClick(i);
    });
    const onBarClick = (index: number) => {
      const hit = { index };
      if (!customMode) {
        // a click on a bar plays that bar
        const m = piece.measures[hit.index];
        stopSequence(); audio();
        playSequence(piece.notes.filter((n) => n.start >= m.start - 1e-9 && n.start < m.start + m.length - 1e-9 && (ps.hand === 'both' || n.staff === ps.hand)).map((n) => ({ ...n, start: n.start - m.start })), ps.bpm, undefined, undefined, { warp: makeWarp(piece.tempoMap), base: m.start });
        return;
      }
      if (sel === null) { sel = hit.index; ps.setCustom(hit.index, hit.index); }
      else { ps.setCustom(sel, hit.index); sel = null; }
      refresh();
    };
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    let listening: 'none' | 'sel' | 'all' = 'none';
    const resetListen = () => { listening = 'none'; ornMode = false; listen.textContent = '🔊 ' + t('prac.listenSel'); listenAll.textContent = '🔊 ' + t('prac.listenAll'); };
    let listenRaf = 0;
    let listenBeatNow: number | null = null;
    let listenNotes: typeof piece.notes = [];
    const warp = makeWarp(piece.tempoMap);
    let listenCur = { t0: 0, beat: 0, bpm: 100 };
    const followListen = () => {
      cancelAnimationFrame(listenRaf);
      const loop = () => {
        if (listening === 'none') { listenBeatNow = null; piano.mark([], 'demo'); piano.releaseAll(); return; }
        const beat = warp.beatAt(warp.w(listenCur.beat) + (audio().currentTime - outputDelay() + 0.03 - listenCur.t0) / (60 / listenCur.bpm));
        listenBeatNow = Math.max(listenCur.beat, beat);
        if (beat >= listenCur.beat) {
          showHandsAt(beat, true);
          piano.mark((listenNotes === piece.notes || true ? ornList.filter((o) => (ps.hand === 'both' || o.staff === ps.hand) && o.start >= listenCur.beat - 1e-9) : listenNotes).filter((n) => n.start <= beat && endOf(n) > beat).map((n) => n.midi), 'demo');
        }
        listenRaf = requestAnimationFrame(loop);
      };
      listenRaf = requestAnimationFrame(loop);
    };
    const unitL = 4 / piece.timeSig[1];
    /** (Re)starts playback of `listenNotes` from `beat` at the current tempo; the metronome follows the toggle live. */
    const playFrom = (beat: number) => {
      const bpm = ps.bpm;
      listenCur = { t0: audio().currentTime + 0.08, beat, bpm };
      playSequence(listenNotes.filter((n) => n.start + n.dur > beat + 1e-9).map((n) => ({ ...n, start: Math.max(0, n.start - beat) })), bpm, resetListen,
        { on: () => metro, unit: unitL, perBar: piece.measures[0].length, beatOffset: beat }, { warp, base: beat });
      followListen();
    };
    const retimeListen = () => {
      const beat = warp.beatAt(warp.w(listenCur.beat) + (audio().currentTime - listenCur.t0) / (60 / listenCur.bpm));
      stopSequence();
      playFrom(Math.max(listenCur.beat, beat));
    };
    const startListen = (all: boolean) => {
      if (listening !== 'none') { stopSequence(); resetListen(); return; }
      audio();
      if (all) {
        listening = 'all'; ornMode = true; listenAll.textContent = '■ ' + t('prac.stop');
        listenNotes = piece.notes.filter((n) => ps.hand === 'both' || n.staff === ps.hand);
        playFrom(0);
      } else {
        const r = ps.region; listening = 'sel'; ornMode = true; listen.textContent = '■ ' + t('prac.stop');
        listenNotes = ps.notesInRegion();
        playFrom(r.startBeat);
      }
    };
    const listen = h('button', { class: 'ghost', onclick: () => startListen(false) }, '🔊 ' + t('prac.listenSel'));
    const listenAll = h('button', { class: 'ghost', onclick: () => startListen(true) }, '🔊 ' + t('prac.listenAll'));
    const handSel = h('div', { class: 'row' }, ...([['both', 'prac.both'], [1, 'prac.right'], [2, 'prac.left']] as const).map(([v, k]) => h('button', { class: 'pill small' + (ps.hand === v ? ' on' : ''), onclick: (ev: Event) => { ps.hand = v as 1 | 2 | 'both'; handSel.querySelectorAll('button').forEach((b) => b.classList.remove('on')); (ev.target as HTMLElement).classList.add('on'); refresh(); } }, t(k))));
    const metroBtn = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: metro, onchange: (e: Event) => { metro = (e.target as HTMLInputElement).checked; this.settings.metronome = metro; this.save(); } }), t('prac.metro'));
    const handsBtn = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: this.settings.showHands, onchange: (e: Event) => { this.settings.showHands = (e.target as HTMLInputElement).checked; this.save(); piano.setHandsEnabled(this.settings.showHands); if (this.settings.showHands) showIdle(); } }), t('prac.showhands'));
    const engravedBtn = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: useEngraved, disabled: this.settings.mode === 'kid', onchange: (e: Event) => {
      useEngraved = (e.target as HTMLInputElement).checked;
      this.settings.engraver = useEngraved ? 'verovio' : 'classic'; this.save(); lastFocusMeasure = -1; lastFocusRow = -1; refresh();
    } }), t('prac.engraved'));
    const namesBtn = h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: showNames, onchange: (e: Event) => { showNames = (e.target as HTMLInputElement).checked; this.settings.showNames = showNames; this.save(); refresh(); } }), t('prac.names'));

    const instPills = h('div', {});
    const drawInst = () => { instPills.replaceChildren(this.instrumentPills(this.instCatalog, () => drawInst())); };
    drawInst();
    if (!this.instCatalog.length) void sampler.catalog().then((c) => { this.instCatalog = c; drawInst(); }).catch(() => undefined);
    const fallLabels = { back: t('common.close'), start: t('fall.start'), both: t('fall.both'), right: t('fall.right'), left: t('fall.left'), again: t('fall.again'), done: t('fall.done'), wait: t('fall.wait') };
    const fallHost = h('div', { class: 'fall-host', hidden: true });
    let fallView: ReturnType<typeof openFalling> | null = null;
    const viewNames = { en: ['Score', 'Falling notes'], fr: ['Partition', 'Notes qui tombent'], es: ['Partitura', 'Notas que caen'] }[getLang() as 'en' | 'fr' | 'es'] ?? ['Score', 'Falling notes'];
    const setView = (falling: boolean) => {
      if (falling) {
        if (running) stop();
        fallView = openFalling(piece, this.inputs, fallLabels, { embedded: true, hand: ps.hand, onHand: (v) => {
          ps.hand = v;
          handSel.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', (['both', 1, 2] as const)[i] === v));
          if (listening !== 'none') { listenNotes = listening === 'all' ? piece.notes.filter((n) => v === 'both' || n.staff === v) : ps.notesInRegion(); retimeListen(); }
          refresh();
        } });
        fallView.follow(() => (listening !== 'none' ? listenBeatNow : null));
        fallHost.replaceChildren(fallView.el);
      } else { fallView?.stop(); fallView = null; fallHost.replaceChildren(); }
      fallHost.hidden = !falling;
      wrap.hidden = falling;
      fb.hidden = falling;
      viewTabs.forEach((b, i) => { b.classList.toggle('on', (i === 1) === falling); b.setAttribute('aria-selected', String((i === 1) === falling)); });
      if (!falling) requestAnimationFrame(drawStaff);
    };
    const viewTabs = [0, 1].map((i) => h('button', { class: 'pill' + (i === 0 ? ' on' : ''), role: 'tab', 'aria-selected': String(i === 0), onclick: () => setView(i === 1) }, (i === 1 ? '▼ ' : '♪ ') + viewNames[i]));
    const viewSwitch = h('div', { class: 'view-switch', role: 'tablist' }, ...viewTabs);
    this.cleanup.push(() => fallView?.stop());
    const body = h('div', { class: 'page wide' },
      h('div', { class: 'row between' },
        h('div', {}, h('button', { class: 'ghost', onclick: () => (pathId ? this.learn() : this.intro(piece)) }, '← ' + t('common.back')), h('b', { class: 'ptitle' }, ` ${piece.title}`)),
        h('div', { class: 'row topact' }, listen, listenAll, h('div', { class: 'metrowrap' }, tempoBtn, tempoPop), playBtn)),
      viewSwitch,
      info, planEl, h('div', { class: 'row between' }, h('div', { class: 'row' }, h('small', {}, t('prac.instrument')), instPills), h('small', { class: 'dim hint' }, t('prac.clickhint'))), wrap, fallHost,
      fb, pianoHolder,
      h('div', { class: 'panel' },
        h('div', { class: 'adv' }, h('small', {}, t('prac.size')), sizeBar),
                h('div', { class: 'adv' }, h('small', {}, t('prac.hands')), handSel), h('div', { class: 'row' }, namesBtn, handsBtn, engravedBtn)));
    tempoPop.append(h('div', { class: 'row' }, h('small', {}, t('prac.bpm')), bpmLabel), bpmInput, metroBtn, this.metroPills());
    this.shell('library', body);
    this.cleanup.push(() => document.removeEventListener('click', closePop), off, stopSequence, () => { running = false; timers.forEach(clearTimeout); });
    refresh();
    window.addEventListener('resize', drawStaff);
    this.cleanup.push(() => window.removeEventListener('resize', drawStaff));
    requestAnimationFrame(drawStaff);
    void document.fonts?.load('40px Bravura').then(() => drawStaff());
    void (ps.assist.defaultChunk, expectedNow);
  }

  // ---------------------------------------------------------------- rank
  rankScreen() {
    this.view = () => this.rankScreen();
    const rp = rankProgress(this.profile);
    const body = h('div', { class: 'page narrow' },
      h('div', { class: 'row' },
        h('button', { class: 'pill', onclick: () => void this.settingsScreen() }, pathText().settings),
        h('button', { class: 'pill', onclick: () => this.library() }, pathText().pieces)),
      h('h3', {}, tierText().yours),
      h('div', { class: 'row' }, ...TIERS.map((k) => h('button', { class: 'pill' + (getTier() === k ? ' on' : ''), onclick: () => { setTier(k); this.rankScreen(); } }, tierText().tiers[k]))),
      h('div', { class: 'card rankhero' }, h('div', { class: 'rankname big' }, `${this.rankName(rp.rank)} ${['I', 'II', 'III'][rp.tier - 1]}`),
        h('div', { class: 'bar' }, h('i', { style: { width: Math.round(rp.fraction * 100) + '%' } })), h('small', {}, `${this.profile.xp} XP`), h('p', { class: 'dim' }, t('rank.how'))),
      h('div', { class: 'ladder' }, ...RANKS.map((r) => {
        const cur = r.id === rp.rank.id, passed = r.index < rp.rank.index;
        return h('div', { class: 'rung' + (cur ? ' cur' : passed ? ' passed' : '') },
          h('b', {}, this.rankName(r)), h('small', {}, `${r.minXp} XP`), r.gate ? h('small', {}, this.gateText(r)) : null);
      })),
      h('h3', {}, t('rank.stats')),
      h('p', {}, t('rank.best', { n: this.profile.bestStreak })), h('p', {}, t('rank.passages', { n: this.profile.passages })), h('p', {}, t('rank.warmups', { n: this.profile.warmups })),
      h('h3', {}, t('rank.mastered')),
      Object.keys(this.profile.mastered).length ? h('ul', {}, ...Object.values(this.profile.mastered).map((m) => h('li', {}, `★ ${m.title} — ${m.difficulty.toFixed(1)} · ${Math.round(m.accuracy * 100)}%`))) : h('p', { class: 'dim' }, t('home.none')));
    this.shell('rank', body);
  }

  // ---------------------------------------------------------------- settings
  async settingsScreen() {
    this.view = () => void this.settingsScreen();
    let insts: InstrumentInfo[] = [];
    try { insts = await sampler.catalog(); } catch { /* packs missing */ }
    const test = h('div', { class: 'chip' }, t('set.test'));
    let micDevs: MediaDeviceInfo[] = [];
    try { await navigator.mediaDevices.getUserMedia({ audio: true }).then((st) => st.getTracks().forEach((x) => x.stop())); micDevs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput'); } catch { /* no permission */ }
    const micSel = h('select', { onchange: (e: Event) => { this.settings.micDeviceId = (e.target as HTMLSelectElement).value; this.inputs.micDeviceId = this.settings.micDeviceId; this.save(); void this.inputs.setKind('mic'); } },
      h('option', { value: '' }, 'Défaut Windows'), ...micDevs.map((d) => h('option', { value: d.deviceId, selected: d.deviceId === this.settings.micDeviceId }, d.label || d.deviceId.slice(0, 8))));
    const devSel = h('select', { onchange: (e: Event) => { this.settings.midiDeviceId = (e.target as HTMLSelectElement).value; this.save(); void this.inputs.setKind('midi', this.settings.midiDeviceId); } },
      h('option', { value: '' }, this.midiDevices.length ? '—' : t('set.nodev')), ...this.midiDevices.map((d) => h('option', { value: d.id, selected: d.id === this.settings.midiDeviceId }, d.name)));
    const body = h('div', { class: 'page narrow settings-page' },
      h('div', { class: 'set-hero' }, settingsMascot(), h('h2', {}, t('set.title'))),
      h('label', {}, { en: 'Account · avatar', fr: 'Compte · avatar', es: 'Cuenta · avatar' }[getLang() as 'en' | 'fr' | 'es'] ?? 'Avatar'),
      avatarPicker(this.profile.avatar || 'noto', getLang() as 'en' | 'fr' | 'es', (id) => { this.profile = { ...this.profile, avatar: id }; this.save(); document.querySelector('.avatar-btn')?.replaceChildren(avatarSvg(id, 40)); }),
      h('label', {}, t('set.lang')),
      h('div', { class: 'row' }, ...(['en', 'fr', 'es'] as Lang[]).map((l) => h('button', { class: 'pill' + (getLang() === l ? ' on' : ''), onclick: () => { this.profile = { ...this.profile, lang: l }; setLang(l); this.save(); this.settingsScreen(); } }, { en: 'English', fr: 'Français', es: 'Español' }[l]))),
      h('label', {}, t('set.input')),
      h('div', { class: 'row' }, ...(['midi', 'mic', 'keyboard'] as const).map((k) => h('button', { class: 'pill' + (this.settings.input === k ? ' on' : ''), onclick: () => { this.settings.input = k; this.save(); void this.inputs.setKind(k, this.settings.midiDeviceId); void this.settingsScreen(); } }, t('in.' + k)))),
      this.settings.input === 'midi' ? h('div', {}, h('label', {}, t('set.midi')), devSel) : null,
      this.settings.input === 'mic' ? h('div', {}, h('label', {}, 'Micro / entrée audio'), micSel, h('label', {}, t('set.mic')), h('input', { type: 'range', min: 0.002, max: 0.08, step: 0.002, value: this.settings.micSensitivity, oninput: (e: Event) => { const v = +(e.target as HTMLInputElement).value; this.settings.micSensitivity = v; this.inputs.micSensitivity = v; this.save(); void this.inputs.setKind('mic'); } })) : null,
      h('label', {}, t('set.instrument')),
      this.instrumentPills(insts, () => void this.settingsScreen()),
      h('label', {}, { en: 'Colour', fr: 'Couleur', es: 'Color' }[getLang() as 'en' | 'fr' | 'es'] ?? 'Colour'),
      h('div', { class: 'row palettes' }, ...PALETTES.map((p) => h('button', { class: 'swatch ' + p + (this.settings.palette === p ? ' on' : ''), title: PALETTE_NAMES[getLang() as 'en' | 'fr' | 'es']?.[p] ?? p, 'aria-label': PALETTE_NAMES[getLang() as 'en' | 'fr' | 'es']?.[p] ?? p, 'aria-pressed': String(this.settings.palette === p), onclick: () => { this.settings.palette = p; this.save(); this.applyMode(); void this.settingsScreen(); } }, this.settings.palette === p ? '✓' : ''))),
      h('label', {}, t('set.mode')),
      h('div', { class: 'row' }, ...(['adult', 'kid'] as const).map((k) => h('button', { class: 'pill' + (this.settings.mode === k ? ' on' : ''), onclick: () => { this.settings.mode = k; if (k === 'kid') { this.settings.showNames = true; } this.save(); this.applyMode(); void this.settingsScreen(); } }, t('set.mode.' + k)))),
      toggleCard('metronome', t('set.beat'), this.settings.metronome, (on) => { this.settings.metronome = on; this.save(); }, { on: ONOFF[getLang() as 'en' | 'fr' | 'es'].on, off: ONOFF[getLang() as 'en' | 'fr' | 'es'].off }),
      h('div', { class: 'metro-sounds' }, this.metroPills()),
      toggleCard('hands', t('prac.showhands'), this.settings.showHands, (on) => { this.settings.showHands = on; this.save(); }, { on: ONOFF[getLang() as 'en' | 'fr' | 'es'].on, off: ONOFF[getLang() as 'en' | 'fr' | 'es'].off }),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: this.settings.slowRetry, onchange: (e: Event) => { this.settings.slowRetry = (e.target as HTMLInputElement).checked; this.save(); } }), t('prac.slowset')),
      h('div', { class: 'row' }, h('small', {}, t('prac.slowafter')), ...[3, 4, 5, 6].map((n) => h('button', { class: 'pill small' + (this.settings.slowAfter === n ? ' on' : ''), onclick: () => { this.settings.slowAfter = n; this.save(); void this.settingsScreen(); } }, String(n)))),
      h('div', { class: 'row' }, h('small', {}, t('prac.slowtempo')), ...[40, 50, 60, 70].map((n) => h('button', { class: 'pill small' + (Math.round(this.settings.slowPct * 100) === n ? ' on' : ''), onclick: () => { this.settings.slowPct = n / 100; this.save(); void this.settingsScreen(); } }, String(n)))),
      h('p', { class: 'dim' }, t('set.pedalhint')),
      h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: this.settings.voice, onchange: (e: Event) => { this.settings.voice = (e.target as HTMLInputElement).checked; setVoiceEnabled(this.settings.voice); this.save(); } }), t('set.voice')),
      test,
      h('h3', {}, t('set.licences')),
      h('details', { class: 'credits' }, h('summary', {}, t('set.licnote')), h('ul', {}, ...insts.map((i) => h('li', {}, i.credit, ' — ', h('a', { href: i.url, target: '_blank', rel: 'noreferrer' }, 'source'))))),
      h('button', { class: 'danger', onclick: () => { if (confirm(t('set.confirm'))) { this.profile = newProfile(); this.settings = { ...this.settings, onboarded: false }; this.imports = []; saveImports([]); resetJourney(); resetDifficulty(); this.save(); this.onboarding(); } } }, t('set.reset')));
    this.shell('settings', body);
    const off = this.inputs.on((m) => { test.textContent = `♪ ${noteName(m % 12, 0)}${Math.floor(m / 12) - 1}`; });
    this.cleanup.push(off);
  }
}
