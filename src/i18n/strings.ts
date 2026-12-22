import type { Lang } from '../core/types';

type Dict = Record<string, string>;

const en: Dict = {
  tagline: 'Learn piano and harmony from zero to Maestro',
  'nav.home': 'Home', 'nav.library': 'Library', 'nav.levels': 'Learn', 'nav.games': 'Games', 'nav.videos': 'Videos', 'nav.profile': 'Rank', 'nav.settings': 'Settings',
  'ob.title': 'Welcome to Noteo', 'ob.name': 'What should we call you?', 'ob.lang': 'Language', 'ob.level': 'How would you describe your piano level?',
  'ob.new': 'Brand new', 'ob.new.d': 'I have never played. Start from the very first note.',
  'ob.some': 'Some basics', 'ob.some.d': 'I can read a little and play simple melodies.',
  'ob.intermediate': 'Intermediate', 'ob.intermediate.d': 'I play pieces with both hands.',
  'ob.advanced': 'Advanced', 'ob.advanced.d': 'I play demanding repertoire. Pro and Maestro must be earned!',
  'ob.start': 'Start', 'ob.input': 'How will you play?',
  'in.midi': 'MIDI keyboard', 'in.mic': 'Acoustic piano (microphone)', 'in.keyboard': 'Computer keyboard (test)',
  'home.hello': 'Hello, {name}', 'home.continue': 'Pick a piece and start practising', 'home.streak': '{n}-day streak',
  'home.xp': '{xp} XP', 'home.next': '{xp} XP to {rank}', 'home.gate': 'XP reached! Master pieces to unlock {rank}: {need}',
  'home.suggest': 'Suggested for your level', 'home.recent': 'Your mastered pieces', 'home.none': 'Nothing mastered yet. Your first piece is waiting.',
  'fall.btn': 'Falling notes', 'fall.start': 'Start', 'fall.both': 'Both hands', 'fall.right': 'Right', 'fall.left': 'Left', 'fall.again': 'Restart', 'fall.done': 'Finished', 'fall.wait': 'Play the highlighted key',
  'lib.title': 'Library', 'lib.import': 'Import a score', 'lib.import.hint': 'MIDI (.mid), MusicXML (.xml, .musicxml, .mxl). PDF scores are converted to playable notes with Audiveris (takes a minute); otherwise they open in the reader.',
  'lib.builtin': 'Public-domain pieces', 'lib.mine': 'Your imports', 'lib.empty': 'No imported scores yet.', 'lib.error': 'Could not read this file: {msg}',
  'lib.omrpage': 'Reading page {page} of {total}…', 'lib.omrrecover': 'Some pages could not be read: saving the others ({page}/{total})…', 'lib.omrcancel': 'Cancel', 'lib.legacy': 'Imported with an older version: re-import the file to get dynamics, pedal, clefs and the latest fixes (your progress is kept).', 'lib.reimport': 'Re-import', 'lib.reimportType': 'Choose a MIDI or MusicXML file (for a PDF, import it again as a new piece).', 'lib.omrfixed': '{n} bar(s) had a rhythm that did not fit and were adjusted automatically.', 'lib.omrcancelled': 'PDF import cancelled.', 'lib.omrskip': 'Page(s) {list} could not be read and were left out (marked on the score).', 'lib.omr': 'Reading the score in “{name}”… this can take a minute or two.', 'lib.omrfail': 'Could not convert the PDF ({msg}). Try another file or export MusicXML.', 'lib.omrbad': '{n} bar(s) have a rhythm that does not add up (marked in red, bars {list}): the recognition probably got them wrong.',
  'lib.pdf': 'PDF scores are not supported yet. Export MusicXML or MIDI from your notation software (MuseScore can convert PDFs it created).',
  'lib.remove': 'Remove', 'lib.play': 'Play',
  'diff.beginner': 'Beginner', 'diff.easy': 'Easy', 'diff.intermediate': 'Intermediate', 'diff.advanced': 'Advanced', 'diff.expert': 'Expert', 'diff.virtuoso': 'Virtuoso',
  'rank.rookie': 'Rookie', 'rank.apprentice': 'Apprentice', 'rank.intermediate': 'Intermediate', 'rank.advanced': 'Advanced', 'rank.pro': 'Pro', 'rank.virtuoso': 'Virtuoso', 'rank.maestro': 'Maestro',
  'rank.up': 'Rank up! You are now {rank}', 'rank.how': 'Earn XP by clearing passages. Mastering whole pieces unlocks the higher ranks.',
  'rank.req': 'Requires {n} mastered pieces of difficulty {d}+', 'rank.req2': 'and {n} of difficulty {d}+', 'rank.have': 'You have {a}/{b}',
  'rank.mastered': 'Mastered pieces', 'rank.stats': 'Stats', 'rank.best': 'Best streak: {n} days', 'rank.passages': 'Passages cleared: {n}', 'rank.warmups': 'Warm-ups done: {n}',
  'intro.title': 'About this piece', 'intro.key': 'Key', 'intro.time': 'Time signature', 'intro.tempo': 'Tempo', 'intro.acc': 'Accidentals in the key signature', 'intro.diff': 'Difficulty',
  'intro.none': 'none', 'intro.flats': '{n} flat(s)', 'intro.sharps': '{n} sharp(s)', 'intro.bars': '{n} bars',
  'intro.say': '{title}, by {composer}. It is in {key}, in {num} over {den} time, at about {bpm} beats per minute. The key signature has {acc}. Let us warm up with the scale first.',
  'intro.say.anon': '{title}. It is in {key}, in {num} over {den} time, at about {bpm} beats per minute. The key signature has {acc}. Let us warm up with the scale first.',
  'intro.warm': 'Start with the scale', 'intro.skip': 'Skip warm-up', 'intro.listen': 'Replay intro',
  'warm.title': 'Warm-up: {scale}', 'warm.prompt': 'Play the {scale} scale, one octave up, starting on {note}. You have {n} tries.',
  'warm.attempt': 'Try {a} of {n}', 'warm.wrong': 'Not quite: expected {exp}, you played {got}. Start again from {first}.',
  'warm.demo': 'Here is the scale. Watch the keys, then you will play it.', 'warm.replay': 'Your turn: play it back.', 'warm.done': 'Scale complete. Now the piece!',
  'warm.skip': 'Skip', 'warm.listening': 'Listening…',
  'prac.title': 'Practice', 'prac.size': 'Section size', 'prac.auto': 'Auto', 'prac.bars': '{n} bar(s)', 'prac.half': 'Half bar', 'prac.custom': 'Custom selection',
  'prac.suggested': 'Suggested', 'prac.yours': 'Your choice', 'prac.selecthint': 'Click a bar, then shift-click another to select a passage.',
  'prac.bpm': 'Tempo', 'prac.metro': 'Metronome', 'prac.names': 'Note names', 'res.dyn': 'Dynamics', 'res.pedal': 'Pedal', 'fb.dynLouder': 'Bar {m} ({lvl}): play louder than the {than} passage.', 'fb.dynSofter': 'Bar {m} ({lvl}): play softer than the {than} passage.', 'fb.pedalMissing': 'Bar {m}: hold the sustain pedal here.', 'fb.pedalChange': 'Bar {m}: lift and press the pedal again (pedal change).', 'prac.original': 'Original', 'prac.engraved': 'Engraved score', 'prac.hands': 'Hands', 'prac.both': 'Both', 'prac.right': 'Right', 'prac.left': 'Left',
  'prac.play': 'Play', 'prac.stop': 'Stop', 'prac.listen': 'Listen', 'prac.showhands': 'Show hands & fingering', 'prac.tempoBtn': 'Tempo', 'metro.click': 'Click', 'metro.cowbell': 'Cowbell', 'metro.pulse': 'Pulse', 'prac.listenSel': 'Listen to selection', 'prac.listenAll': 'Listen to whole piece', 'prac.instrument': 'Instrument', 'prac.clickhint': 'Tip: click a bar to hear it.', 'prac.slowmsg': 'Slowing down: play this part slowly, then we go back to full speed.', 'prac.slowset': 'Slow practice after repeated misses', 'prac.slowafter': 'Misses before slowing down', 'prac.slowtempo': 'Slow tempo (%)', 'set.mode': 'Mode', 'set.mode.adult': 'Adult', 'set.mode.kid': 'Kid', 'set.beat': 'Metronome / beat guide', 'kid.hello': 'Hi {name}!', 'kid.play': 'Play', 'kid.pieces': 'My pieces', 'kid.stars': 'My stars', 'kid.bravo': 'Bravo!', 'kid.next': 'Next', 'kid.yourturn': 'Your turn!', 'prac.countin': 'Count-in…', 'prac.go': 'Go!', 'prac.waiting': 'Play the highlighted notes',
  'prac.plan': 'Plan', 'prac.step': 'Step {i} of {n}', 'prac.learn': 'Learn {label}', 'prac.combine': 'Put together {label}', 'prac.next': 'Next', 'prac.retry': 'Again',
  'prac.attempt': 'Attempt {n}', 'prac.passes': 'Clean runs in a row: {a}/{b}', 'prac.tempo': 'Tempo {pct}%', 'prac.finished': 'Piece mastered!',
  'res.pitch': 'Notes', 'res.rhythm': 'Rhythm', 'res.overall': 'Overall', 'res.xp': '+{n} XP',
  'res.perfect': 'Great! Clean and in time.', 'res.passed': 'Passed.', 'res.failed': 'Not there yet.',
  'fb.late': 'Bar {m}, beat {b}: {note} came {ms} ms late.', 'fb.early': 'Bar {m}, beat {b}: {note} came {ms} ms early.',
  'fb.wrong': 'Bar {m}, beat {b}: expected {note}, you played {got}.', 'fb.missed': 'Bar {m}, beat {b}: the note {note} was missing.',
  'fb.rushing': 'You are rushing: you speed up through the passage. Listen to the metronome.', 'fb.dragging': 'You are dragging: you slow down through the passage.',
  'fb.extra': 'You played {n} extra note(s).', 'fb.focus': 'Let us loop bar(s) {a}–{b} until it is solid.',
  'loop.cleared': 'Passage cleared!', 'loop.slower': 'Let us ease the tempo a little.', 'loop.faster': 'Good. Back up a notch.', 'loop.again': 'Clean! Once more.', 'loop.keep': 'Try again.', 'loop.slow': 'Let us slow down and get this part right, then back to full speed.', 'loop.normal': 'Well done. Back to normal tempo.',
  'set.title': 'Settings', 'set.voice': 'Voice coach', 'set.input': 'Input', 'set.midi': 'MIDI device', 'set.nodev': 'No MIDI device found', 'set.mic': 'Microphone sensitivity',
  'set.lang': 'Language', 'set.reset': 'Reset progress', 'set.confirm': 'Erase all progress?', 'set.test': 'Test: play a key',
  'lbl.bar': 'Bar', 'lbl.bars': 'Bars', 'lbl.half1': 'first half', 'lbl.half2': 'second half', 'lbl.start': 'From the start to {x}',
  'set.instrument': 'Instrument sound', 'inst.piano': 'Piano', 'inst.rhodes': 'Electric piano', 'inst.guitar': 'Guitar', 'set.licnote': 'Sound & font licences', 'set.loading': 'Loading sounds', 'set.licences': 'Sound credits', 'set.pedalhint': 'Notes follow your keyboard velocity. A MIDI sustain pedal is supported (the space bar acts as a pedal on the computer keyboard).',
  'common.back': 'Back', 'common.close': 'Close', 'common.ok': 'OK', 'common.save': 'Save', 'common.beat': 'beat',
  'status.midi': 'MIDI: {name}', 'status.nomidi': 'MIDI: no device', 'status.mic': 'Microphone on', 'status.kbd': 'Computer keyboard: A S D F G H J K = C D E F G A B C',
};

const fr: Dict = {
  tagline: 'Apprends le piano et l’harmonie, de zéro à Maestro',
  'nav.home': 'Accueil', 'nav.library': 'Bibliothèque', 'nav.levels': 'Apprendre', 'nav.games': 'Jeux', 'nav.videos': 'Vidéos', 'nav.profile': 'Rang', 'nav.settings': 'Réglages',
  'ob.title': 'Bienvenue dans Noteo', 'ob.name': 'Comment doit-on t’appeler ?', 'ob.lang': 'Langue', 'ob.level': 'Comment décrirais-tu ton niveau au piano ?',
  'ob.new': 'Débutant complet', 'ob.new.d': 'Je n’ai jamais joué. On commence par la première note.',
  'ob.some': 'Quelques bases', 'ob.some.d': 'Je lis un peu et je joue des mélodies simples.',
  'ob.intermediate': 'Intermédiaire', 'ob.intermediate.d': 'Je joue des morceaux à deux mains.',
  'ob.advanced': 'Avancé', 'ob.advanced.d': 'Je joue du répertoire exigeant. Pro et Maestro se méritent !',
  'ob.start': 'Commencer', 'ob.input': 'Comment vas-tu jouer ?',
  'in.midi': 'Clavier MIDI', 'in.mic': 'Piano acoustique (micro)', 'in.keyboard': 'Clavier d’ordinateur (test)',
  'home.hello': 'Salut, {name}', 'home.continue': 'Choisis un morceau et commence à t’entraîner', 'home.streak': 'Série de {n} jours',
  'home.xp': '{xp} XP', 'home.next': '{xp} XP pour {rank}', 'home.gate': 'XP atteints ! Maîtrise des morceaux pour débloquer {rank} : {need}',
  'home.suggest': 'Suggéré pour ton niveau', 'home.recent': 'Tes morceaux maîtrisés', 'home.none': 'Rien de maîtrisé pour l’instant. Ton premier morceau t’attend.',
  'fall.btn': 'Notes qui tombent', 'fall.start': 'Démarrer', 'fall.both': 'Deux mains', 'fall.right': 'Droite', 'fall.left': 'Gauche', 'fall.again': 'Recommencer', 'fall.done': 'Terminé', 'fall.wait': 'Joue la touche en surbrillance',
  'lib.title': 'Bibliothèque', 'lib.import': 'Importer une partition', 'lib.import.hint': 'MIDI (.mid), MusicXML (.xml, .musicxml, .mxl). Les PDF de partitions sont convertis en notes jouables avec Audiveris (environ une minute) ; sinon ils s’ouvrent dans le lecteur.',
  'lib.builtin': 'Morceaux libres de droits', 'lib.mine': 'Tes imports', 'lib.empty': 'Aucune partition importée.', 'lib.error': 'Impossible de lire ce fichier : {msg}',
  'lib.omrpage': 'Lecture de la page {page} sur {total}…', 'lib.omrrecover': 'Certaines pages sont illisibles : récupération des autres ({page}/{total})…', 'lib.omrcancel': 'Annuler', 'lib.legacy': 'Importé avec une ancienne version : réimporte le fichier pour avoir les nuances, la pédale, les clés et les dernières corrections (ta progression est gardée).', 'lib.reimport': 'Réimporter', 'lib.reimportType': 'Choisis un fichier MIDI ou MusicXML (pour un PDF, importe-le à nouveau comme nouvelle pièce).', 'lib.omrfixed': '{n} mesure(s) au rythme incohérent ont été corrigées automatiquement.', 'lib.omrcancelled': 'Import du PDF annulé.', 'lib.omrskip': 'Page(s) {list} illisible(s), laissée(s) de côté (signalé sur la partition).', 'lib.omr': 'Lecture de la partition de « {name} »… cela peut prendre une ou deux minutes.', 'lib.omrfail': 'Conversion du PDF impossible ({msg}). Essaie un autre fichier ou exporte du MusicXML.', 'lib.omrbad': '{n} mesure(s) ont un rythme qui ne tombe pas juste (en rouge, mesures {list}) : la reconnaissance s’est probablement trompée.',
  'lib.pdf': 'Les PDF ne sont pas encore pris en charge. Exporte du MusicXML ou du MIDI depuis ton logiciel de notation.',
  'lib.remove': 'Retirer', 'lib.play': 'Jouer',
  'diff.beginner': 'Débutant', 'diff.easy': 'Facile', 'diff.intermediate': 'Intermédiaire', 'diff.advanced': 'Avancé', 'diff.expert': 'Expert', 'diff.virtuoso': 'Virtuose',
  'rank.rookie': 'Rookie', 'rank.apprentice': 'Apprenti', 'rank.intermediate': 'Intermédiaire', 'rank.advanced': 'Avancé', 'rank.pro': 'Pro', 'rank.virtuoso': 'Virtuose', 'rank.maestro': 'Maestro',
  'rank.up': 'Rang supérieur ! Tu es maintenant {rank}', 'rank.how': 'Gagne des XP en réussissant des passages. Maîtriser des morceaux entiers débloque les rangs supérieurs.',
  'rank.req': 'Demande {n} morceaux maîtrisés de difficulté {d}+', 'rank.req2': 'et {n} de difficulté {d}+', 'rank.have': 'Tu en as {a}/{b}',
  'rank.mastered': 'Morceaux maîtrisés', 'rank.stats': 'Statistiques', 'rank.best': 'Meilleure série : {n} jours', 'rank.passages': 'Passages réussis : {n}', 'rank.warmups': 'Échauffements : {n}',
  'intro.title': 'À propos du morceau', 'intro.key': 'Tonalité', 'intro.time': 'Mesure', 'intro.tempo': 'Tempo', 'intro.acc': 'Altérations à la clé', 'intro.diff': 'Difficulté',
  'intro.none': 'aucune', 'intro.flats': '{n} bémol(s)', 'intro.sharps': '{n} dièse(s)', 'intro.bars': '{n} mesures',
  'intro.say': '{title}, de {composer}. Il est en {key}, à {num} sur {den}, à environ {bpm} pulsations par minute. L’armure comporte {acc}. Échauffons-nous d’abord avec la gamme.',
  'intro.say.anon': '{title}. Il est en {key}, à {num} sur {den}, à environ {bpm} pulsations par minute. L’armure comporte {acc}. Échauffons-nous d’abord avec la gamme.',
  'intro.warm': 'Commencer par la gamme', 'intro.skip': 'Passer l’échauffement', 'intro.listen': 'Réécouter l’intro',
  'warm.title': 'Échauffement : {scale}', 'warm.prompt': 'Joue la gamme de {scale}, sur une octave, en partant de {note}. Tu as {n} essais.',
  'warm.attempt': 'Essai {a} sur {n}', 'warm.wrong': 'Pas tout à fait : attendu {exp}, tu as joué {got}. Reprends depuis {first}.',
  'warm.demo': 'Voici la gamme. Regarde les touches, puis tu la joueras.', 'warm.replay': 'À toi : rejoue-la.', 'warm.done': 'Gamme réussie. Place au morceau !',
  'warm.skip': 'Passer', 'warm.listening': 'J’écoute…',
  'prac.title': 'Entraînement', 'prac.size': 'Taille de la section', 'prac.auto': 'Auto', 'prac.bars': '{n} mesure(s)', 'prac.half': 'Demi-mesure', 'prac.custom': 'Sélection libre',
  'prac.suggested': 'Suggéré', 'prac.yours': 'Ton choix', 'prac.selecthint': 'Clique une mesure, puis maj-clique une autre pour sélectionner un passage.',
  'prac.bpm': 'Tempo', 'prac.metro': 'Métronome', 'prac.names': 'Noms des notes', 'res.dyn': 'Nuances', 'res.pedal': 'Pédale', 'fb.dynLouder': 'Mesure {m} ({lvl}) : joue plus fort que le passage {than}.', 'fb.dynSofter': 'Mesure {m} ({lvl}) : joue plus doucement que le passage {than}.', 'fb.pedalMissing': 'Mesure {m} : garde la pédale enfoncée ici.', 'fb.pedalChange': 'Mesure {m} : relève puis renfonce la pédale (changement de pédale).', 'prac.original': 'Original', 'prac.engraved': 'Partition gravée', 'prac.hands': 'Mains', 'prac.both': 'Les deux', 'prac.right': 'Droite', 'prac.left': 'Gauche',
  'prac.play': 'Jouer', 'prac.stop': 'Stop', 'prac.listen': 'Écouter', 'prac.showhands': 'Afficher les mains et les doigts', 'prac.tempoBtn': 'Tempo', 'metro.click': 'Clic', 'metro.cowbell': 'Cowbell', 'metro.pulse': 'Pulsation', 'prac.listenSel': 'Écouter la sélection', 'prac.listenAll': 'Écouter tout le morceau', 'prac.instrument': 'Instrument', 'prac.clickhint': 'Astuce : clique sur une mesure pour l’écouter.', 'prac.slowmsg': 'On ralentit : joue ce passage lentement, puis on reviendra au tempo normal.', 'prac.slowset': 'Travail lent après des erreurs répétées', 'prac.slowafter': 'Erreurs avant de ralentir', 'prac.slowtempo': 'Tempo lent (%)', 'set.mode': 'Mode', 'set.mode.adult': 'Adulte', 'set.mode.kid': 'Enfant', 'set.beat': 'Métronome / repère du tempo', 'kid.hello': 'Salut {name} !', 'kid.play': 'Jouer', 'kid.pieces': 'Mes morceaux', 'kid.stars': 'Mes étoiles', 'kid.bravo': 'Bravo !', 'kid.next': 'Suivant', 'kid.yourturn': 'À toi !', 'prac.countin': 'Décompte…', 'prac.go': 'Go !', 'prac.waiting': 'Joue les notes en surbrillance',
  'prac.plan': 'Plan', 'prac.step': 'Étape {i} sur {n}', 'prac.learn': 'Apprendre {label}', 'prac.combine': 'Assembler {label}', 'prac.next': 'Suivant', 'prac.retry': 'Encore',
  'prac.attempt': 'Essai {n}', 'prac.passes': 'Passages propres d’affilée : {a}/{b}', 'prac.tempo': 'Tempo {pct} %', 'prac.finished': 'Morceau maîtrisé !',
  'res.pitch': 'Notes', 'res.rhythm': 'Rythme', 'res.overall': 'Global', 'res.xp': '+{n} XP',
  'res.perfect': 'Super ! Propre et en rythme.', 'res.passed': 'Réussi.', 'res.failed': 'Pas encore.',
  'fb.late': 'Mesure {m}, temps {b} : {note} en retard de {ms} ms.', 'fb.early': 'Mesure {m}, temps {b} : {note} en avance de {ms} ms.',
  'fb.wrong': 'Mesure {m}, temps {b} : attendu {note}, tu as joué {got}.', 'fb.missed': 'Mesure {m}, temps {b} : la note {note} manquait.',
  'fb.rushing': 'Tu précipites : tu accélères au fil du passage. Écoute le métronome.', 'fb.dragging': 'Tu traînes : tu ralentis au fil du passage.',
  'fb.extra': 'Tu as joué {n} note(s) en trop.', 'fb.focus': 'On boucle la/les mesure(s) {a}–{b} jusqu’à ce que ce soit solide.',
  'loop.cleared': 'Passage réussi !', 'loop.slower': 'On ralentit un peu le tempo.', 'loop.faster': 'Bien. On remonte d’un cran.', 'loop.again': 'Propre ! Encore une fois.', 'loop.keep': 'Réessaie.', 'loop.slow': 'On ralentit pour bien travailler ce passage, puis on revient au tempo normal.', 'loop.normal': 'Bien joué. On revient au tempo normal.',
  'set.title': 'Réglages', 'set.voice': 'Coach vocal', 'set.input': 'Entrée', 'set.midi': 'Périphérique MIDI', 'set.nodev': 'Aucun périphérique MIDI', 'set.mic': 'Sensibilité du micro',
  'set.lang': 'Langue', 'set.reset': 'Réinitialiser la progression', 'set.confirm': 'Effacer toute la progression ?', 'set.test': 'Test : joue une touche',
  'lbl.bar': 'Mesure', 'lbl.bars': 'Mesures', 'lbl.half1': 'première moitié', 'lbl.half2': 'seconde moitié', 'lbl.start': 'Depuis le début jusqu’à {x}',
  'set.instrument': 'Son de l’instrument', 'inst.piano': 'Piano', 'inst.rhodes': 'Piano électrique', 'inst.guitar': 'Guitare', 'set.licnote': 'Licences des sons et polices', 'set.loading': 'Chargement des sons', 'set.licences': 'Crédits des sons', 'set.pedalhint': 'Les notes suivent la vélocité de ton clavier. La pédale de sustain MIDI est prise en charge (la barre d’espace sert de pédale sur le clavier d’ordinateur).',
  'common.back': 'Retour', 'common.close': 'Fermer', 'common.ok': 'OK', 'common.save': 'Enregistrer', 'common.beat': 'temps',
  'status.midi': 'MIDI : {name}', 'status.nomidi': 'MIDI : aucun périphérique', 'status.mic': 'Micro actif', 'status.kbd': 'Clavier : A S D F G H J K = do ré mi fa sol la si do',
};

const es: Dict = {
  tagline: 'Aprende piano y armonía, de cero a Maestro',
  'nav.home': 'Inicio', 'nav.library': 'Biblioteca', 'nav.levels': 'Aprender', 'nav.games': 'Juegos', 'nav.videos': 'Vídeos', 'nav.profile': 'Rango', 'nav.settings': 'Ajustes',
  'ob.title': 'Bienvenido a Noteo', 'ob.name': '¿Cómo te llamamos?', 'ob.lang': 'Idioma', 'ob.level': '¿Cómo describirías tu nivel de piano?',
  'ob.new': 'Principiante total', 'ob.new.d': 'Nunca he tocado. Empecemos por la primera nota.',
  'ob.some': 'Algunas bases', 'ob.some.d': 'Leo un poco y toco melodías sencillas.',
  'ob.intermediate': 'Intermedio', 'ob.intermediate.d': 'Toco piezas con las dos manos.',
  'ob.advanced': 'Avanzado', 'ob.advanced.d': 'Toco repertorio exigente. ¡Pro y Maestro se ganan!',
  'ob.start': 'Empezar', 'ob.input': '¿Cómo vas a tocar?',
  'in.midi': 'Teclado MIDI', 'in.mic': 'Piano acústico (micrófono)', 'in.keyboard': 'Teclado del ordenador (prueba)',
  'home.hello': 'Hola, {name}', 'home.continue': 'Elige una pieza y empieza a practicar', 'home.streak': 'Racha de {n} días',
  'home.xp': '{xp} XP', 'home.next': '{xp} XP para {rank}', 'home.gate': '¡XP alcanzados! Domina piezas para desbloquear {rank}: {need}',
  'home.suggest': 'Sugerido para tu nivel', 'home.recent': 'Tus piezas dominadas', 'home.none': 'Aún no dominas ninguna. Tu primera pieza te espera.',
  'fall.btn': 'Notas que caen', 'fall.start': 'Empezar', 'fall.both': 'Ambas manos', 'fall.right': 'Derecha', 'fall.left': 'Izquierda', 'fall.again': 'Reiniciar', 'fall.done': 'Terminado', 'fall.wait': 'Toca la tecla resaltada',
  'lib.title': 'Biblioteca', 'lib.import': 'Importar una partitura', 'lib.import.hint': 'MIDI (.mid), MusicXML (.xml, .musicxml, .mxl). Los PDF de partituras se convierten en notas con Audiveris (aprox. un minuto); si no, se abren en el lector.',
  'lib.builtin': 'Piezas de dominio público', 'lib.mine': 'Tus importaciones', 'lib.empty': 'Aún no hay partituras importadas.', 'lib.error': 'No se pudo leer el archivo: {msg}',
  'lib.omrpage': 'Leyendo la página {page} de {total}…', 'lib.omrrecover': 'Algunas páginas no se pudieron leer: guardando las demás ({page}/{total})…', 'lib.omrcancel': 'Cancelar', 'lib.legacy': 'Importado con una versión anterior: vuelve a importar el archivo para tener dinámica, pedal, claves y las últimas correcciones (se conserva tu progreso).', 'lib.reimport': 'Reimportar', 'lib.reimportType': 'Elige un archivo MIDI o MusicXML (para un PDF, impórtalo de nuevo como pieza nueva).', 'lib.omrfixed': '{n} compás(es) con un ritmo incoherente se corrigieron automáticamente.', 'lib.omrcancelled': 'Importación del PDF cancelada.', 'lib.omrskip': 'No se pudieron leer las páginas {list}; se omitieron (indicado en la partitura).', 'lib.omr': 'Leyendo la partitura de «{name}»… puede tardar uno o dos minutos.', 'lib.omrfail': 'No se pudo convertir el PDF ({msg}). Prueba otro archivo o exporta MusicXML.', 'lib.omrbad': '{n} compás(es) tienen un ritmo que no cuadra (en rojo, compases {list}): el reconocimiento probablemente falló.',
  'lib.pdf': 'Los PDF aún no son compatibles. Exporta MusicXML o MIDI desde tu programa de notación.',
  'lib.remove': 'Quitar', 'lib.play': 'Tocar',
  'diff.beginner': 'Principiante', 'diff.easy': 'Fácil', 'diff.intermediate': 'Intermedio', 'diff.advanced': 'Avanzado', 'diff.expert': 'Experto', 'diff.virtuoso': 'Virtuoso',
  'rank.rookie': 'Rookie', 'rank.apprentice': 'Aprendiz', 'rank.intermediate': 'Intermedio', 'rank.advanced': 'Avanzado', 'rank.pro': 'Pro', 'rank.virtuoso': 'Virtuoso', 'rank.maestro': 'Maestro',
  'rank.up': '¡Subes de rango! Ahora eres {rank}', 'rank.how': 'Gana XP superando pasajes. Dominar piezas enteras desbloquea los rangos altos.',
  'rank.req': 'Requiere {n} piezas dominadas de dificultad {d}+', 'rank.req2': 'y {n} de dificultad {d}+', 'rank.have': 'Tienes {a}/{b}',
  'rank.mastered': 'Piezas dominadas', 'rank.stats': 'Estadísticas', 'rank.best': 'Mejor racha: {n} días', 'rank.passages': 'Pasajes superados: {n}', 'rank.warmups': 'Calentamientos: {n}',
  'intro.title': 'Sobre esta pieza', 'intro.key': 'Tonalidad', 'intro.time': 'Compás', 'intro.tempo': 'Tempo', 'intro.acc': 'Alteraciones en la armadura', 'intro.diff': 'Dificultad',
  'intro.none': 'ninguna', 'intro.flats': '{n} bemol(es)', 'intro.sharps': '{n} sostenido(s)', 'intro.bars': '{n} compases',
  'intro.say': '{title}, de {composer}. Está en {key}, en {num} por {den}, a unos {bpm} pulsos por minuto. La armadura tiene {acc}. Calentemos primero con la escala.',
  'intro.say.anon': '{title}. Está en {key}, en {num} por {den}, a unos {bpm} pulsos por minuto. La armadura tiene {acc}. Calentemos primero con la escala.',
  'intro.warm': 'Empezar con la escala', 'intro.skip': 'Saltar calentamiento', 'intro.listen': 'Repetir intro',
  'warm.title': 'Calentamiento: {scale}', 'warm.prompt': 'Toca la escala de {scale}, una octava, empezando en {note}. Tienes {n} intentos.',
  'warm.attempt': 'Intento {a} de {n}', 'warm.wrong': 'Casi: se esperaba {exp}, tocaste {got}. Empieza de nuevo desde {first}.',
  'warm.demo': 'Esta es la escala. Mira las teclas y luego la tocarás tú.', 'warm.replay': 'Tu turno: tócala.', 'warm.done': 'Escala completada. ¡Ahora la pieza!',
  'warm.skip': 'Saltar', 'warm.listening': 'Escuchando…',
  'prac.title': 'Práctica', 'prac.size': 'Tamaño de la sección', 'prac.auto': 'Auto', 'prac.bars': '{n} compás(es)', 'prac.half': 'Medio compás', 'prac.custom': 'Selección libre',
  'prac.suggested': 'Sugerido', 'prac.yours': 'Tu elección', 'prac.selecthint': 'Haz clic en un compás y luego mayús-clic en otro para seleccionar un pasaje.',
  'prac.bpm': 'Tempo', 'prac.metro': 'Metrónomo', 'prac.names': 'Nombres de notas', 'res.dyn': 'Dinámica', 'res.pedal': 'Pedal', 'fb.dynLouder': 'Compás {m} ({lvl}): toca más fuerte que el pasaje {than}.', 'fb.dynSofter': 'Compás {m} ({lvl}): toca más suave que el pasaje {than}.', 'fb.pedalMissing': 'Compás {m}: mantén el pedal aquí.', 'fb.pedalChange': 'Compás {m}: levanta y vuelve a pisar el pedal (cambio de pedal).', 'prac.original': 'Original', 'prac.engraved': 'Partitura grabada', 'prac.hands': 'Manos', 'prac.both': 'Ambas', 'prac.right': 'Derecha', 'prac.left': 'Izquierda',
  'prac.play': 'Tocar', 'prac.stop': 'Parar', 'prac.listen': 'Escuchar', 'prac.showhands': 'Mostrar manos y dedos', 'prac.tempoBtn': 'Tempo', 'metro.click': 'Clic', 'metro.cowbell': 'Cowbell', 'metro.pulse': 'Pulso', 'prac.listenSel': 'Escuchar la selección', 'prac.listenAll': 'Escuchar toda la pieza', 'prac.instrument': 'Instrumento', 'prac.clickhint': 'Consejo: haz clic en un compás para oírlo.', 'prac.slowmsg': 'Vamos más lento: toca este pasaje despacio y luego volvemos al tempo normal.', 'prac.slowset': 'Práctica lenta tras fallos repetidos', 'prac.slowafter': 'Fallos antes de ir más lento', 'prac.slowtempo': 'Tempo lento (%)', 'set.mode': 'Modo', 'set.mode.adult': 'Adulto', 'set.mode.kid': 'Niño', 'set.beat': 'Metrónomo / guía del tempo', 'kid.hello': '¡Hola {name}!', 'kid.play': 'Jugar', 'kid.pieces': 'Mis piezas', 'kid.stars': 'Mis estrellas', 'kid.bravo': '¡Bravo!', 'kid.next': 'Siguiente', 'kid.yourturn': '¡Tu turno!', 'prac.countin': 'Cuenta atrás…', 'prac.go': '¡Ya!', 'prac.waiting': 'Toca las notas resaltadas',
  'prac.plan': 'Plan', 'prac.step': 'Paso {i} de {n}', 'prac.learn': 'Aprender {label}', 'prac.combine': 'Unir {label}', 'prac.next': 'Siguiente', 'prac.retry': 'Otra vez',
  'prac.attempt': 'Intento {n}', 'prac.passes': 'Pasadas limpias seguidas: {a}/{b}', 'prac.tempo': 'Tempo {pct} %', 'prac.finished': '¡Pieza dominada!',
  'res.pitch': 'Notas', 'res.rhythm': 'Ritmo', 'res.overall': 'Global', 'res.xp': '+{n} XP',
  'res.perfect': '¡Genial! Limpio y a tiempo.', 'res.passed': 'Superado.', 'res.failed': 'Todavía no.',
  'fb.late': 'Compás {m}, tiempo {b}: {note} llegó {ms} ms tarde.', 'fb.early': 'Compás {m}, tiempo {b}: {note} llegó {ms} ms pronto.',
  'fb.wrong': 'Compás {m}, tiempo {b}: se esperaba {note}, tocaste {got}.', 'fb.missed': 'Compás {m}, tiempo {b}: faltó la nota {note}.',
  'fb.rushing': 'Te aceleras: vas más rápido a lo largo del pasaje. Escucha el metrónomo.', 'fb.dragging': 'Te arrastras: vas más lento a lo largo del pasaje.',
  'fb.extra': 'Tocaste {n} nota(s) de más.', 'fb.focus': 'Repetimos el/los compás(es) {a}–{b} hasta dominarlo.',
  'loop.cleared': '¡Pasaje superado!', 'loop.slower': 'Bajemos un poco el tempo.', 'loop.faster': 'Bien. Subimos un escalón.', 'loop.again': '¡Limpio! Una vez más.', 'loop.keep': 'Inténtalo otra vez.', 'loop.slow': 'Vamos a tocarlo despacio para dominar este pasaje y luego volvemos al tempo normal.', 'loop.normal': 'Bien hecho. Volvemos al tempo normal.',
  'set.title': 'Ajustes', 'set.voice': 'Entrenador de voz', 'set.input': 'Entrada', 'set.midi': 'Dispositivo MIDI', 'set.nodev': 'Sin dispositivo MIDI', 'set.mic': 'Sensibilidad del micrófono',
  'set.lang': 'Idioma', 'set.reset': 'Reiniciar progreso', 'set.confirm': '¿Borrar todo el progreso?', 'set.test': 'Prueba: toca una tecla',
  'lbl.bar': 'Compás', 'lbl.bars': 'Compases', 'lbl.half1': 'primera mitad', 'lbl.half2': 'segunda mitad', 'lbl.start': 'Desde el inicio hasta {x}',
  'set.instrument': 'Sonido del instrumento', 'inst.piano': 'Piano', 'inst.rhodes': 'Piano eléctrico', 'inst.guitar': 'Guitarra', 'set.licnote': 'Licencias de sonidos y fuentes', 'set.loading': 'Cargando sonidos', 'set.licences': 'Créditos de sonidos', 'set.pedalhint': 'Las notas siguen la velocidad de tu teclado. Se admite el pedal de sustain MIDI (la barra espaciadora hace de pedal en el teclado del ordenador).',
  'common.back': 'Atrás', 'common.close': 'Cerrar', 'common.ok': 'OK', 'common.save': 'Guardar', 'common.beat': 'tiempo',
  'status.midi': 'MIDI: {name}', 'status.nomidi': 'MIDI: sin dispositivo', 'status.mic': 'Micrófono activo', 'status.kbd': 'Teclado: A S D F G H J K = do re mi fa sol la si do',
};

export const DICTS: Record<Lang, Dict> = { en, fr, es };
export const SPEECH_LANG: Record<Lang, string> = { en: 'en-US', fr: 'fr-FR', es: 'es-ES' };

let current: Lang = 'en';
export const setLang = (l: Lang) => { current = l; };
export const getLang = () => current;

export function t(key: string, vars: Record<string, string | number> = {}): string {
  const s = DICTS[current][key] ?? en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

const NOTE_NAMES_LATIN = ['do', 'do♯', 're', 're♯', 'mi', 'fa', 'fa♯', 'sol', 'sol♯', 'la', 'la♯', 'si'];
export function spokenKey(name: string): string {
  // "C minor" -> localized spoken text
  const m = /^([A-G])([#b♯♭]?) (major|minor)$/.exec(name.replace('#', '♯').replace(/b(?= )/, '♭'));
  if (!m) return name;
  const base: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
  const acc = m[2];
  const mode = { en: { major: 'major', minor: 'minor' }, fr: { major: 'majeur', minor: 'mineur' }, es: { major: 'mayor', minor: 'menor' } }[current][m[3] as 'major' | 'minor'];
  if (current === 'en') return `${m[1]}${acc === '♯' ? ' sharp' : acc === '♭' ? ' flat' : ''} ${mode}`;
  const accTxt = acc === '♯' ? (current === 'fr' ? ' dièse' : ' sostenido') : acc === '♭' ? (current === 'fr' ? ' bémol' : ' bemol') : '';
  const b = base[m[1]];
  return `${b[0].toUpperCase() + b.slice(1)}${accTxt} ${mode}`;
}
void NOTE_NAMES_LATIN;
