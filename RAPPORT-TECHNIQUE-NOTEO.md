# RAPPORT TECHNIQUE NOTEO — module d’import

Date : 1 décembre 2026. Racine inspectée : C:\Users\ghbmu\noteo-omr-work.
Tous les chemins relatifs ci-dessous partent de cette racine. Lecture nouvelle des sources ; aucun code applicatif modifié. « absent » = non implémenté/non présent dans le périmètre inspecté ; « inconnu » = non vérifié. Les extraits des annexes sont copiés automatiquement des fichiers lus, sans réécriture.

1. STACK
1.1 TypeScript 7.0.2, JavaScript CommonJS pour Electron, HTML/CSS ; cible ES2022 et DOM, mode strict (tsconfig.json). Front-end DOM maison, pas de React/Next/Vue dans package.json ni src/main.ts. Vite 8.4.0 ; Three.js 0.187.0 pour les mains 3D ; Electron 45.5.0 ; version produit 0.1.0. Versions installées, non seulement plages ^ de package.json. Entrée : index.html -> src/main.ts -> src/ui/app.ts.
1.2 Back-end HTTP : absent du chemin applicatif inspecté. Processus Node/Electron local en electron/main.cjs, IPC vers Audiveris ; framework serveur et base distante : absent. Persistance JSON localStorage : src/ui/app.ts:26–28 et src/core/store.ts. Hébergement : liaison locale .vercel/project.json au projet noteo-3d ; URL et état de production : inconnu. Le fichier .env.local existe ; son contenu n’a pas été lu ni exposé.
1.3 Web et desktop Electron ; packaging explicite Windows x64 NSIS/portable (package.json). macOS/iOS souhaités dans HANDOFF.md, pas de cible livrée vérifiée ; Android : absent du packaging inspecté. La conversion PDF n’existe qu’avec le pont Electron et Audiveris externe installé.
1.4 Arborescence principale, deux niveaux, sans dépendances ni artefacts :
.github/workflows/
electron/{main.cjs,preload.cjs}
public/{instruments/,library/,voices/,logo.svg}
src/{assets/,core/,i18n/,io/,ui/,main.ts}
tests/{core.test.ts,dynamics.test.ts,engrave.test.ts,fingering.test.ts,inputs-safety.test.ts,ornaments.test.ts,session.test.ts,slow.test.ts}
tools/{omr-benchmark/,voices/,build-instruments.py,logos-gen2.py}
Racine : package.json, package-lock.json, tsconfig.json, vite.config.ts, index.html, README.md, HANDOFF.md, OMR-RESULTS.md. Dossiers d’artefacts présents : build/, dist/, node_modules/, .vercel/, .git/. MEL.md/AGENTS.md : absent à la racine.

2. DÉPENDANCES MUSICALES
Métadonnées lues dans node_modules/<nom>/package.json ; déclarations dans package.json, verrouillage v3 dans package-lock.json.
@tonejs/midi 2.0.28 — lecture/écriture SMF utilisée à l’import ; MIT.
midi-file 1.2.4 — composant SMF transitif de l’écosystème MIDI ; MIT.
fflate 0.8.3 — décompression MXL ; MIT.
opensheetmusicdisplay 3.0.0 — moteur MusicXML installé, aucun appel dans src ; BSD-3-Clause. VexFlow interne éventuel au bundle : version/licence non auditées ; paquet top-level vexflow absent.
verovio 6.4.1 — moteur de gravure WASM installé, aucun appel dans src ; LGPL-3.0-only.
pdfjs-dist 6.5.438 — extraction texte/rasterisation utilitaires PDF ; Apache-2.0.
@vexflow-fonts/bravura 1.0.2 — police musicale Bravura/SMuFL ; OFL-1.1 ; copie locale src/ui/fonts/, licence indiquée dans README.md comme src/ui/fonts/BRAVURA-OFL.txt.
three 0.187.0 — visualisation 3D des mains, pas gravure ; MIT. @types/three 0.187.0 : types, MIT.
Audio : API Web Audio native (src/io/audio.ts, sampler.ts), aucune bibliothèque npm de synthèse externe identifiée. Détection : YIN maison (src/core/pitch.ts), accords maison (src/core/chords.ts), pas de librairie npm de pitch externe.
Audiveris : exécutable externe présent à C:\Program Files\Audiveris\Audiveris.exe ; version exacte installée et licence du binaire : inconnu dans cette nouvelle inspection. OMR-RESULTS.md indique 5.x ; ne pas traiter cette mention comme preuve de version. Le projet Audiveris est identifié AGPL v3 dans l’inspection antérieure, mais l’audit de distribution du binaire et de ses dépendances reste inconnu.
Banques sonores, versions exactes absentes du package npm : README.md/HANDOFF.md attribuent Salamander Grand Piano V3 à Alexander Holm (CC BY 3.0), jRhodes3d à Jeff Learman (CC BY 4.0 selon ces documents), Shinyguitar à D. Smolken/Karoryfer (CC0). Ambiguïté CC BY-NC historique signalée pour jRhodes3d ; licence source non réauditée ici. Voix pré-générées Kokoro-82M : Apache-2.0 selon README/HANDOFF ; versions des outils Python de génération : inconnu. Ce n’est pas une dépendance de reconnaissance de partitions.

3. MODÈLE DE DONNÉES
3.1 Définitions complètes Piece, Note, Measure, Staff, Mode, Lang, ScoreMark, KeyChange, TimeChange, Rest, ValidationIssue, PlayedEvent, Chunk et helpers : ANNEXE A, fichier src/core/types.ts intégral. ImportMeta/TimeMap : annexes B/C. Types d’évaluation : annexe G.
3.2 start/dur et temps des mesures : nombres JavaScript flottants en noires, jamais fractions rationnelles stockées. MIDI : ticks/PPQ ; XML : duration/divisions. BPM = noires/minute. PlayedEvent.time = millisecondes monotones (performance.now), audio = secondes après conversion ; ne pas mélanger ces horloges.
3.3 MIDI : moyennes de pistes séparées de plus de huit demi-tons -> main selon moyenne de piste vs moyenne globale ; sinon programmation dynamique splitHands sur groupes simultanés. Code complet : annexe B. POINT IMPORTANT : la Map DP est indexée par identité des objets raw, mais staffOf est appelé sur des copies créées avec spread : lookup échoue, donc retour au seuil MIDI 60 pour les flux non séparés. C’est une anomalie déduite directement du code, non reproduite par un nouveau test ciblé.
XML : staff explicite >=2 rabattu sur 2 ; plusieurs parties mono-portée divisées selon leur ordre (première moitié main droite), non selon l’instrument. Formule exacte dans parseMusicXml, annexe D. Les silences utilisent un autre calcul ne tenant pas compte de pi pour staff : risque de désalignement multi-parties.
3.4 Calculs exacts dans annexes B/D/H : measure MIDI par recherche binaire dans mesures successives ; XML réassignation des notes par position après tri. keyFifths MIDI première signature sinon histogramme pondéré par durées et corrélation Krumhansl-Kessler ; mode minor seulement si scale='minor'. XML fifths/mode de la première partie réécrits à chaque armure : les champs globaux finissent sur la DERNIÈRE armure, pas nécessairement l’initiale. timeSig global XML = première métrique ; MIDI = première entrée/default 4/4. BPM MIDI premier tempo/default120 corrigé par tmap.quarter puis arrondi ; XML premier tempo établi (mots, sound ou métronome), arrondi, défaut100. XML sans mode : titre puis basse de première mesure servent d’heuristique.
3.5 Changements : MIDI métriques partiellement pris en compte aux frontières de mesures, sans recalage des événements de métrique sur l’échelle tmap ; tempos/armures ultérieurs non conservés. XML keyChanges/timeChanges enregistrés, métrique locale sur Measure ; absoluteTempo enregistre sound[tempo], mais aucun consommateur trouvé dans src hors types/importeur. Métronome ultérieur non enregistré lorsque bpm déjà connu. tempoMap pour rit/rall/accel/a tempo générée via src/core/tempo.ts, appliquée en écoute par makeWarp/playSequence ; évaluation élève à BPM constant. Le rendu emploie les champs globaux, pas les changements.
3.6 Liaisons de prolongation : segments XML contigus fusionnés dans une Note.dur, tieIds initialisé vide, liens éditoriaux non reconstruits. Liaisons de phrasé : slurIds, mais identifiants référencés avant renumérotation des notes, portée/partie non incluse dans clé ; rendu absent. Triolets : tuplet{actual,normal,id}, dur/divisions ; pas de crochet/chiffre de triolet dessiné. Silences : Piece.rests pour XML, pas générés par MIDI ; non dessinés. Ligatures : groupes reconstruits par staff/voice/start/dur dans staff.ts, aucune conservation du beam MusicXML original. Anacrouse : XML implicit='yes' utilise longueur de contenu, TimeChange.pickup seulement si time présent ; absence de représentation éditoriale générale des levées MIDI. Agréments : Note.grace tableaux MIDI, expansion à la lecture, non dessinés/non évalués séparément. Altérations : midi, spelling{step,alter,octave}, accidental limité sharp/flat/natural ; rendu réépelle depuis MIDI/armure globale et ignore l’orthographe importée. Double-altérations et microtonalité éditoriales non conservées fidèlement.

4. IMPORT — TOUS LES FORMATS
4.1–4.5 MIDI (.mid/.midi) : oui. Entrée App.importFile -> parseMidi(data,meta), src/core/midi-import.ts. Étapes : parser SMF ; exclure percussion/canal9/pistes vides ; ticks/PPQ ; classifier quantification ; grille 1/12 pour fichier déjà quantifié, sinon estimation pulse+PLL ou grille1/4 ; affectation mains ; mesures selon signatures ; snap/tri/identifiants/measure ; CC64 première piste concernée ; fusion pédales ; premier tempo et tonalité ; Piece. Code principal intégral annexes B/C, auxiliaires de tonalité annexe H. Erreurs bibliothèque propagées ; aucune note jouable -> exception explicite. UI affiche lib.error. Validation validatePiece non appelée à cet import.

4.1–4.5 MusicXML (.xml/.musicxml) : oui, score-partwise uniquement ; MXL : oui. Entrées parseMusicXml, parseMxl, unzipMxl (src/core/musicxml-import.ts). Étapes MXL : unzipSync intégral ; META-INF/container.xml via regex full-path entre doubles guillemets ; sinon premier XML hors META-INF ; décodage UTF-8. Étapes XML : DOMParser ; racine/parties ; métadonnées ; parcours parties/mesures et curseur ; divisions/armures/métriques ; directions et pédale ; backup/forward ; silences/notes/accords ; ties fusionnés ; articulations/ornements ; mesures ; tri/réindexation ; nuances progressives ; mode heuristique ; tempoMap ; validation/confiance/suspect. Fonctions clés intégrales annexe D. XML mal formé, score-timewise ou absence de parties -> erreurs explicites ; erreurs ZIP propagées, absence de score -> exception. Aucun validateur XSD/DTD complet, limite anti-bombe ZIP, limite divisions/notes ou rejet complet des structures incohérentes implémenté.

4.1–4.5 PDF : oui pour visualisation web ; conversion en Piece conditionnelle au desktop + Audiveris, non garantie. Entrées App.importPdf/openPdf et IPC noteo:omr. Code intégral du gestionnaire et auxiliaires annexe E, orchestration UI annexe F. Ordre : lecture totale du fichier ; pont disponible ? sinon iframe ; recherche exécutable ; vérification en-tête %PDF- et /Encrypt dans premier Mo ; copie temporaire score.pdf ; spawn -batch -export -output ; journal/progression ; premier XML/MXL récursif ; retour octets ; parseMxl/parseMusicXml ; suppression musicXml lors insertion bibliothèque ; suppression dossier temporaire en finally. Pas de conversion PDF.js de glyphes en notes. src/io/pdf.ts fournit uniquement texte, résumé et raster ; code intégral annexe I. Exceptions Audiveris affichées toast 15s, pas de repli silencieux desktop vers viewer ; aucun timeout dans IPC actuel. En-tête PDF et test /Encrypt ne sont pas un validateur PDF exhaustif.

4.1–4.5 Images PNG/JPG/TIFF/photos : non ; sélection/dispatch/public API d’import image : absent ; pipeline OCR image utilisateur : absent. Audiveris pourrait avoir des capacités propres, mais IPC n’accepte que les octets PDF. Donc aucune fonction clé à coller pour l’image.
Autres : JSON exportable mais import JSON utilisateur absent ; extensions non MIDI/MXL/PDF envoyées au parseur XML si importFile appelé directement, pas d’auto-détection MIME. Pas d’import MEI, ABC, audio/WAV/MP3 ou tablature identifié. Bibliothèque builtin construite en TypeScript dans src/core/library.ts, pas import externe.

5. AFFICHAGE
5.1 Moteur maison Canvas 2D src/ui/staff.ts, Bravura/SMuFL ; règles src/core/engrave.ts. OSMD/Verovio inutilisés dans src.
5.2 Pas de conversion intermédiaire Piece->MusicXML/OSMD : renderStaff consomme Piece directement. Conversion géométrique : mesures en lignes, espacement moitié temps/moitié rang d’attaque ; MIDI réépelé selon armure globale ; position diatonique -> hauteur sur clé fixe sol/fa ; durée -> tête/dot/hampe/drapeaux/ligatures ; glyphes associés à Note.id pour résultats. Code exact du calcul de hauteur et du passage principal en annexe J ; fonctions de géométrie annexes K. renderStaff entier est reproduit en annexe J depuis src/ui/staff.ts, il ne s’agit pas d’un convertisseur de format séparé. Notes triées par start indispensables à notesBetween. Virtualisation par bande viewTop/viewH ; WeakMap cache attaques par objet Piece : remplacer Piece plutôt que muter notes en place pour invalider.
5.3 Oui : Audiveris génère un MusicXML externe ; parseMusicXml conserve xml dans Piece.musicXml mais App.importFile/saveImports le suppriment. Export manuel exportMusicXml génère score-partwise4.0, divisions12 dans src/core/export.ts (annexe L). Il n’est pas utilisé par le rendu principal. Export accessible seulement via scoreTools, module sans appel trouvé depuis App ; donc pas affirmer un bouton accessible dans la navigation actuelle.

6. INSTRUMENTS
Pédagogie/modèle piano deux mains, deux portées et clés fixes sol/fa ; Staff=1|2. Timbres piano/rhodes/guitar via sampler (src/io/sampler.ts, public/instruments/manifest.json, App.applyInstrument). Seuls banque, couches de vélocité, release et trim changent ; aucune tablature ni adaptation de portées/clés selon le timbre. Partie MusicXML d’instrument quelconque peut être réduite vers ces deux portées ; ce n’est pas support orchestral fidèle. Transposition instrumentale, portée percussion, notation vocale/paroles : absent de l’import inspecté.

7. SUIVI DU JEU DE L’ÉLÈVE
7.1 Web MIDI (note-on/off et CC64), microphone getUserMedia/Web Audio, clavier ordinateur et écran. USB/Bluetooth : aucune pile dédiée, dépend de ce qu’expose Web MIDI ; compatibilité concrète inconnu.
7.2 src/io/inputs.ts (Inputs et bindComputerKeyboard), src/core/pitch.ts (YIN/NoteTracker), src/core/chords.ts (détection optionnelle), src/ui/keyboard.ts (piano écran), src/core/evaluator.ts, src/ui/session.ts, src/ui/app.ts (horodatage et conduite).
7.3 evaluate filtre par start/région/staff, apparie midi identique le plus proche en temps puis hauteur fausse, fenêtre preset250–450ms ; expectedTime=t0+(note.start-regionStartBeat)*60000/bpm. Note.measure et measures[measure].start localisent les défauts ; dur n’est pas évalué, vélocité/off/pédale non notés. WaitSession groupe start arrondi au millième de noire, attend les hauteurs ; timing non noté. Code complet évaluation annexe G.
7.4 Contrat à ne pas casser : midi entier compatible piano ; start/dur noires finies et dur>0 ; notes triées ; id unique et stable pour coloration ; staff1/2 pour filtre ; measure index zéro correspondant au tableau measures ; mesures ordonnées start/length cohérents et index cohérent ; bpm en noires/minute ; Piece.id pour bibliothèque/progression. dur/Measure.length indispensables au découpage, à l’audio et à la borne de région même si dur n’est pas noté. Maintenir ou adapter explicitement marks/pedals/ornements/tempoMap pour lecture et noms/keyFifths/mode/timeSig pour affichage/exercices. Ne pas changer start en secondes sans migrer TOUS ces consommateurs et les imports localStorage sans schéma/version.
Micro : AnalyserNode4096 + requestAnimationFrame sur thread interface, pas AudioWorklet ; calibration50frames, YIN et filtre stabilité, prob>.8 ; émission monophonique via NoteTracker. chordEnabled faux par défaut ; détection accord n’alimente pas une évaluation polyphonique complète.

8. CONTRAINTES
8.1 Local uniquement dans chemins inspectés : lecture mémoire navigateur/renderer, Audiveris processus local et fichiers temporaires desktop. Aucun endpoint distant d’OMR identifié. Audiveris non fourni dans build.files, installation séparée.
8.2 package.json private:true, license:UNLICENSED : aucune licence open source du code applicatif accordée par ce manifeste. Statut commercial effectif : inconnu. Dépendances restent sous leurs licences, notamment LGPL Verovio/AGPL Audiveris à auditer avant distribution/service ; aucune conclusion juridique globale déduite du seul mode IPC.
8.3 Aucun plafond explicite de taille fichier, pages, notes ou temps dans l’UI/IPC ; lecture arrayBuffer intégrale, unzipSync et parsing XML synchrones : blocage mémoire/thread possible. MIDI coupe la création après idx>5000 (jusqu’à5001mesures), sans erreur dédiée. Gros spreads Math.max(...notes) peuvent atteindre limites moteur ; performance chiffrée mobile : inconnu. evaluate fait passages attendues×événements ; validatePiece filtre par mesure/voix ; renderer virtualisé mais parcourt/calcul cache densité. Synth fallback24voix ; sampler48voix, décode toutes les couches de l’instrument avec4workers, buffers conservés, pas de boucle de sustain. Hors-ligne desktop conçu avec assets locaux ; fonctionnement de toutes les banques file:// non revérifié. Web : pas de service worker identifié, pas de garantie hors-ligne après fermeture ; Web MIDI/micro nécessitent navigateur et permissions adaptés. Persistance localStorage sans contrôle de schéma ni signalement quota ; taille garantie : absent. Timeout30min uniquement outil benchmark, pas application.

9. TESTS
Commande exécutée réellement : npm --prefix "C:\Users\ghbmu\noteo-omr-work" test -- --run
Résultat : exit0,8fichiers,80tests réussis,6,65s. Aucun test réel PDF/Electron ni contrôle visuel exécuté pour ce rapport. Le précédent chiffre81 ne correspond pas au répertoire actuel : tests/midi-real-diag.test.ts absent.
Framework Vitest5.1.2, jsdom31.0.1, vite.config.ts test.include tests/**/*.test.ts. @playwright/test1.65.1 installé, pas de test visuel automatisé identifié dans tests.
core.test.ts37 : MIDI3 (signature mineure, tempo/métrique/mains/mesures, vide), XML/MXL3 (accords/ties/backups/métadonnées, ZIP, rejets), quantification/pédale3 ; autres analyse/évaluateur/découpage/pratique/pitch. Fixtures générées en mémoire via Midi, octets smf, XML littéral et zipSync (voir fichier).
dynamics.test.ts4, ornaments.test.ts6 : import/lecture expressive ; engrave.test.ts6 : fonctions géométriques, pas pixels Canvas. fingering.test.ts12, inputs-safety.test.ts9 (dont signaux synthétiques piano), session.test.ts3, slow.test.ts3.
Recherche de fichiers .mid/.midi/.pdf/.xml/.musicxml/.mxl dans tests/,public/library/,tools/omr-benchmark/ : aucun trouvé. Bibliothèque réelle = tableaux TypeScript src/core/library.ts. Outil tools/omr-benchmark/run.cjs référence hors projet Downloads/Moonlight Sonata 3rd Movement.pdf et Moonlight-Sonate-Opus-27-(3rd-Movement).mid, variable NOTEO_REFERENCES ; présence actuelle de ces fichiers externes : inconnu (non relus). Beethoven Virus.pdf mentionné OMR-RESULTS.md sans référence appariée. Journaux OMR présents, pas des fixtures de notes vérifiées.
Couverture de l’import image/OMR de bout en bout, contrôle de schéma MusicXML, golden screenshots, robustesse ZIP malveillant/gros fichier, modulation/levées complexes : absent des tests identifiés. Tests validation/export/éditeur dédiés : absent des huit fichiers listés ; leurs succès ne sont donc pas prouvés par80tests.

10. PROBLÈMES CONNUS
Les points « code » sont établis par lecture ; sauf tests cités, pas de nouvelle reproduction dédiée. Les points « documentation » peuvent être obsolètes.
10.1 MIDI : bug identité Map DP décrit3.3 ; absence séparation voix d’une main ; voice=indice piste et vc===1 pour direction hampes multivoix ne constituent pas une convention uniforme ; quantification forcée1/12 ou binaire1/4/pulse peut détruire nuances rythmiques/tuplets ; notes traversant barres non découpées ; vélocités perdues ; tempo/armure ultérieurs ignorés ; noms enharmoniques normalisés ; métriques pas rewarpées ; début rubato supposé downbeat pouvant supprimer levée/silence initial ; pédale uniquement première piste CC64, gaps<1noire fusionnés et segments<1,5 supprimés ; aucune validation finale ; tronquage mesures5001 ; métadonnées/voix/instrument source non préservées.
10.2 PDF : export Moonlight existant refusé après traitement22feuilles car feuille19 échoue STEMS ; pas preuve de manque mémoire. OMR-RESULTS.md contient encore recommandations heap/crash contradictoires avec sa correction de cause ; ne pas les suivre comme diagnostic établi. Langues OCR absentes dans log ; octave shifts non reliés ; avertissements rythme/pédale. Pas reprise par page, fusion multi-mouvements, vote second moteur, lien page/mesure réel, confidence OMR mesurée ; premier XML arbitraire peut être incomplet/non score. Pas timeout IPC ; annulation côté main mais non exposée preload ; progression exposée mais App.importPdf ne l’abonne pas ; logs partagés %TEMP%/noteo-omr.log concurrents possibles ; répertoire temporaire supprimé même si échec ; test encryption heuristique. Précision/rappel notes/rythme : inconnu, aucun export benchmark.
10.3 Affichage : pas rendu rests/ties/slurs/tuplets/grace/ottava ; dur fusionnée à travers barre rendue comme une seule tête, pas séquence notée liée. Seules doubles ligatures/drapeaux, pas triples ni ligatures à travers silence ; croches pointées .75 échappent au seuil drapeau<=.5 ; têtes choisies seuils2/4 et points seulement .75/1.5/3, notation rythmique non générale. Armure/métrique globales et clés fixes ; spelling/accidental importés ignorés ; pas état d’altération par mesure (bécarres de rappel/intra-mesure peuvent manquer). Espacement heuristique et collisions noms/accords/pédales documentées ; pas contrôle screenshot nouveau. « Liaisons en trop » : inconnu, renderer actuel ne dessine pas de liaisons. Mains mélangées : risque MIDI DP et réduction XML multiparts, pas diagnostic visuel mesuré.
10.4 Code inachevé : readPdfText/crossCheckText sans appel trouvé dans src ; renderPdfPage appelé seulement score-tools. scoreTools/editMeasure aucun appel depuis App/navigation ; export/unrollRepeats non branchés au parcours principal. repeatJumps déclaré mais jamais rempli => repeats absent des imports XML ; haveKey, RawNote.tieOpen, allSlurNotes, openSlurs résiduels/partiels (voir annexeD). Liens slurIds potentiellement invalides après renumérotation ; tieIds vides. Validator durée ignore rests et traite notes fusionnées au-delà de mesure : faux positifs possibles ; confidence proportion de mesures averties, pas probabilité d’exactitude musicale, pas confiance OMR par note. absoluteTempo/keyChanges/timeChanges champs non exploités uniformément ; measureSources/sourcePdf/corrections prévus mais alimentation PDF réelle absente. Éditeur : change select ne met pas index à jour ; ajout note perdu car redraw recharge p.notes ; suppression sans redraw ; pas champ staff. exportMusicXml partiel : pas retour complet rests/ties/slurs/tempo/dynamiques/clés/staves ; exportMidi méta-tempo encodé via VLQ alors que SMF attend trois octets binaires : anomalie de code à tester avant réemploi. unrollRepeats décale mesures sans déplacer notes originales suivantes ; ne pas considérer sa présence comme garantie. Outil benchmark appelle parseMusicXml même pour .mxl et imports Node TS sans extension transitifs potentiellement incompatibles ; non exécuté ici.
README/HANDOFF obsolètes : « pas PDF », « pas ligatures », «37tests », «44+», «80/81», «timeout30min», «mémoire JVM» se contredisent ; le code et le résultat actuel80priment. Pas de TODO/FIXME textuel trouvé dans src lors recherche ciblée ; absence de TODO ne signifie pas complétude.

11. RÉSUMÉ (5 lignes)
MIDI et MusicXML/MXL produisent Piece et passent les tests synthétiques existants ;80tests verts dans8fichiers.
PDF web ne produit pas de notes ; desktop dépend d’Audiveris et l’essai Moonlight existant n’exporte aucun MusicXML.
Rendu piano maison limité : notation éditoriale, changements locaux et liaisons/silences/tuplets non fidèles.
Risques prioritaires : identité DP des mains, alignement curseur/mesures XML, identifiants de liens, changements de tempo et perte de notation.
Contrat critique : noires flottantes, midi, staff1/2, id, measure indexé et measures cohérents ; préserver/migrer données et consommateurs ensemble.

Contrôle final : sections 1–11 et sous-questions relues ; 4.1–4.5 traitées pour chaque format, y compris les formats absents. Tests exécutés : 80/80. Vérification graphique, nouveaux essais OMR et audit juridique : inconnu/non effectués. Fichier créé pour cette demande : RAPPORT-TECHNIQUE-NOTEO.md ; aucun fichier de vérification jetable créé. Ce rapport contient du code et des mentions de ressources pouvant être sous copyright ; leurs licences restent applicables.

ANNEXES — SOURCES EXACTES
Les fichiers intégraux sont reproduits pour éviter de masquer les fonctions auxiliaires indispensables. Le code n’a pas été corrigé.

ANNEXE A — src/core/types.ts
/** Core data model. Time is expressed in quarter-note beats; pitch as MIDI numbers. */

export type Staff = 1 | 2; // 1 = right hand / treble, 2 = left hand / bass
export type Mode = 'major' | 'minor';
export type Lang = 'en' | 'fr' | 'es';

export interface Note {
  id: number;
  midi: number;
  /** start position in quarter-note beats from the beginning of the piece */
  start: number;
  /** duration in quarter-note beats */
  dur: number;
  staff: Staff;
  voice: number;
  /** zero-based measure index */
  measure: number;
  /** playback loudness 0..1 from dynamics (pp..ff) and accents */
  vel?: number;
  /** shortened playback for staccato marks */
  stac?: boolean;
  /** fraction of the written duration that sounds (staccatissimo .25, staccato .5, portato .75, legato/tenuto 1, fermata longer) */
  len?: number;
  /** ornaments for playback only (see core/ornaments.ts) */
  trill?: boolean;
  turn?: boolean;
  upper?: number;
  lower?: number;
  grace?: number[];
  inv?: boolean;
  mord?: 1 | -1;
  trem?: number;
  arp?: boolean;
  /** printed marks for the score view: accent, stac, stacc2 (staccatissimo), tenuto, marcato, fermata */
  art?: string[];
  spelling?: { step: string; alter: number; octave: number };
  accidental?: 'sharp' | 'flat' | 'natural';
  tieIds?: number[];
  slurIds?: number[];
  tuplet?: { actual: number; normal: number; id: string };
  fingering?: number;
  clef?: string;
  ottava?: 8 | -8;
}

export interface Measure {
  index: number;
  /** printed measure number (may be "0" for pickups) */
  number: string;
  start: number;
  length: number;
  timeSig: [number, number];
}

export interface ScoreMark { beat: number; kind: 'dyn' | 'text' | 'wedge'; text?: string; end?: number; cres?: boolean }
export interface KeyChange { beat: number; fifths: number; mode: Mode | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'aeolian' | 'locrian'; confidence: number }
export interface TimeChange { beat: number; signature: [number, number]; pickup?: boolean }
export interface Rest { id: number; start: number; dur: number; staff: Staff; voice: number; measure: number }
export interface ValidationIssue { code: 'duration' | 'accidental' | 'range' | 'tie' | 'structure'; message: string; measure?: number; noteId?: number; confidence: number }

export interface Piece {
  id: string;
  title: string;
  composer: string;
  source: 'midi' | 'musicxml' | 'builtin';
  notes: Note[];
  measures: Measure[];
  /** default tempo in quarter notes per minute */
  bpm: number;
  /** key signature as number of sharps (positive) or flats (negative) */
  keyFifths: number;
  mode: Mode;
  timeSig: [number, number];
  /** original MusicXML text, when available (used by the score view) */
  musicXml?: string;
  /** sustain-pedal ranges in quarter-note beats */
  pedals?: { start: number; end: number }[];
  /** printed directions for the score view (dynamics, hairpins, words such as rit. / dolce) */
  marks?: ScoreMark[];
  /** indices of measures whose written durations do not add up to the time signature (usually a recognition error) */
  suspect?: number[];
  /** tempo curve from rit./rall./accel./a tempo: speed multiplier at each beat (linear in between) */
  tempoMap?: { beat: number; mult: number }[];
  license?: string;
  arranger?: string;
  keyChanges?: KeyChange[];
  timeChanges?: TimeChange[];
  absoluteTempo?: { beat: number; bpm: number; words?: string }[];
  rests?: Rest[];
  repeats?: { jumps: { from: number; to: number; id: string }[] };
  validation?: ValidationIssue[];
  confidence?: number;
  sourcePdf?: string;
  corrections?: Record<number, Note[]>;
  measureSources?: Record<number, { page: number; x: number; y: number; width: number; height: number }>;
}

export interface PlayedEvent {
  midi: number;
  /** milliseconds on any monotonic clock (same clock as the evaluator's t0) */
  time: number;
  velocity?: number;
}

export interface Chunk {
  id: string;
  startBeat: number;
  endBeat: number;
  firstMeasure: number;
  lastMeasure: number;
  label: string;
}

export const pieceDurationBeats = (p: Piece): number => {
  const last = p.measures[p.measures.length - 1];
  return last ? last.start + last.length : 0;
};

/** Turns ordered pedal events (down/up/change) into ranges. */
export function pedalRanges(events: { beat: number; type: 'down' | 'up' | 'change' }[], endBeat: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let open: number | null = null;
  const seen = new Set<string>();
  for (const e of [...events].sort((a, b) => a.beat - b.beat)) {
    const key = e.type + ':' + e.beat.toFixed(3);
    if (seen.has(key)) continue;
    seen.add(key);
    if (e.type === 'down') { if (open === null) open = e.beat; }
    else if (e.type === 'up') { if (open !== null) { if (e.beat > open) out.push({ start: open, end: e.beat }); open = null; } }
    else { if (open !== null && e.beat > open) out.push({ start: open, end: e.beat }); open = e.beat; }
  }
  if (open !== null && endBeat > open) out.push({ start: open, end: endBeat });
  return out;
}

ANNEXE B — src/core/midi-import.ts
import { Midi } from '@tonejs/midi';
import { pedalRanges, type Measure, type Mode, type Note, type Piece } from './types';
import { detectKey, pcToFifths } from './analysis';
import { buildTimeMap } from './quantize';

export interface ImportMeta {
  id?: string;
  title?: string;
  composer?: string;
  license?: string;
}

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function keyToFifths(key: string, scale: string): { fifths: number; mode: Mode } {
  const m = /^([A-G])([#b]?)/.exec(key);
  if (!m) return { fifths: 0, mode: 'major' };
  const pc = (PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  const mode: Mode = scale === 'minor' ? 'minor' : 'major';
  // @tonejs/midi names the key after the signature's major tonic even for minor pieces
  return { fifths: pcToFifths(pc, 'major'), mode };
}

/** Looks like a quantized (score-exported) file if onsets sit on a 1/12-beat grid. */
function looksQuantized(starts: number[]): boolean {
  if (!starts.length) return true;
  let ok = 0;
  for (const s of starts) {
    const g = s * 12;
    if (Math.abs(g - Math.round(g)) < 0.06) ok++;
  }
  return ok / starts.length >= 0.9;
}

export function parseMidi(data: ArrayBuffer | Uint8Array, meta: ImportMeta = {}): Piece {
  const midi = new Midi(data as ArrayBuffer);
  const ppq = midi.header.ppq || 480;
  const tracks = midi.tracks.filter((t) => t.notes.length > 0 && !t.instrument.percussion && t.channel !== 9);
  if (!tracks.length) throw new Error('No playable notes found in this MIDI file.');

  const raw: { midi: number; start: number; dur: number; track: number }[] = [];
  tracks.forEach((t, ti) => {
    for (const n of t.notes) raw.push({ midi: n.midi, start: n.ticks / ppq, dur: n.durationTicks / ppq, track: ti });
  });

  const quantized = looksQuantized(raw.map((r) => r.start));
  // A performed (unquantized) file: find the real pulse, follow the tempo drift and put every note on the written grid.
  const tmap = quantized ? null : buildTimeMap(raw.map((r) => r.start));
  const grid = quantized ? 1 / 12 : 1 / 4;
  const snap = tmap ? (x: number) => Math.round(tmap.toBeat(x) / tmap.pulse) * tmap.pulse : (x: number) => Math.round(x / grid) * grid;
  const snapEnd = tmap ? (s: number, d: number) => Math.max(tmap.pulse, Math.round((tmap.toBeat(s + d) - snap(s)) / tmap.pulse) * tmap.pulse) : (_s: number, d: number) => Math.max(grid, snap(d));
  const tmapOrigin = tmap ? snap(tmap.origin) : 0;

  // hand assignment
  const trackMean = tracks.map((_, ti) => {
    const ns = raw.filter((r) => r.track === ti);
    return ns.reduce((s, r) => s + r.midi, 0) / ns.length;
  });
  const overallMean = raw.reduce((s, r) => s + r.midi, 0) / raw.length;
  const separatedTracks = tracks.length >= 2 && Math.max(...trackMean) - Math.min(...trackMean) > 8;
  let dpStaff: Map<object, 1 | 2> | null = null;
  if (!separatedTracks) {
    const prox = raw.map((r) => ({ midi: r.midi, start: snap(r.start) - tmapOrigin, ref: r as object }));
    const res = splitHands(prox);
    dpStaff = new Map(prox.map((p) => [p.ref, res.get(p) as 1 | 2]));
  }
  const staffOf = (r: { midi: number; track: number; start: number }): 1 | 2 =>
    separatedTracks ? (trackMean[r.track] >= overallMean ? 1 : 2) : dpStaff!.get(r) ?? (r.midi >= 60 ? 1 : 2);

  // time signatures -> measures
  const sigs = (midi.header.timeSignatures.length ? midi.header.timeSignatures : [{ ticks: 0, timeSignature: [4, 4] }]).map(
    (s) => ({ start: s.ticks / ppq, ts: [s.timeSignature[0], s.timeSignature[1]] as [number, number] }),
  );
  const endBeat = Math.max(...raw.map((r) => (tmap ? snap(r.start) - tmapOrigin + snapEnd(r.start, r.dur) : r.start + r.dur)));
  const measures: Measure[] = [];
  let beat = 0, idx = 0, si = 0;
  while (beat < endBeat - 1e-6 || idx === 0) {
    while (si + 1 < sigs.length && sigs[si + 1].start <= beat + 1e-6) si++;
    const ts = sigs[si].ts;
    const length = (ts[0] * 4) / ts[1];
    measures.push({ index: idx, number: String(idx + 1), start: beat, length, timeSig: ts });
    beat += length; idx++;
    if (idx > 5000) break;
  }
  const measureOf = (b: number) => {
    let lo = 0, hi = measures.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (measures[mid].start <= b + 1e-6) lo = mid; else hi = mid - 1;
    }
    return lo;
  };

  const notes: Note[] = raw
    .map((r) => ({ ...r, start: snap(r.start) - tmapOrigin, dur: snapEnd(r.start, r.dur) }))
    .sort((a, b) => a.start - b.start || a.midi - b.midi)
    .map((r, i) => ({ id: i, midi: r.midi, start: r.start, dur: r.dur, staff: staffOf(r), voice: r.track, measure: measureOf(r.start) }));

  const pedalEvents: { beat: number; type: 'down' | 'up' }[] = [];
  const pedalTrack = midi.tracks.find((t) => (t.controlChanges[64]?.length ?? 0) > 0);
  for (const cc of pedalTrack?.controlChanges[64] ?? []) pedalEvents.push({ beat: tmap ? Math.max(0, tmap.toBeat(cc.ticks / ppq) - tmapOrigin) : cc.ticks / ppq, type: cc.value >= 0.5 ? 'down' : 'up' });
  const lastM = measures[measures.length - 1];
  const tempo = (midi.header.tempos[0]?.bpm ?? 120) / (tmap ? tmap.quarter : 1);
  const k = midi.header.keySignatures[0];
  const key = k ? keyToFifths(k.key, k.scale) : detectKey(notes);

  return {
    id: meta.id ?? `midi-${(meta.title ?? midi.name ?? 'piece').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title: meta.title || midi.name || 'Untitled MIDI',
    composer: meta.composer ?? '',
    source: 'midi',
    notes,
    measures,
    bpm: Math.round(tempo),
    keyFifths: key.fifths,
    mode: key.mode,
    timeSig: sigs[0].ts,
    pedals: mergePedals(pedalRanges(pedalEvents, lastM.start + lastM.length)),
    license: meta.license,
  };
}


/**
 * Splits one stream of notes into two hands. Chords are cut at the best point; the cut is chosen by dynamic programming so that each
 * hand stays within a comfortable span (about an octave and a half) and keeps close to where it just was, instead of a fixed middle-C line.
 * Returns the staff (1 = right hand, 2 = left hand) for every input note object.
 */
function splitHands<T extends { midi: number; start: number }>(notes: T[]): Map<T, 1 | 2> {
  const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
  const groups: T[][] = [];
  for (const n of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g[0].start - n.start) < 1e-6) g.push(n); else groups.push([n]);
  }
  const out = new Map<T, 1 | 2>();
  if (!groups.length) return out;
  const centre = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const rangeOf = (xs: number[]) => (xs.length ? Math.max(...xs) - Math.min(...xs) : 0);
  // state k = number of lowest notes of the group that go to the left hand
  const cost = (g: T[], k: number, prev: { k: number; g: T[] } | null) => {
    const ms = g.map((n) => n.midi), lh = ms.slice(0, k), rh = ms.slice(k);
    let c = 0;
    c += Math.max(0, rangeOf(lh) - 14) * 3 + Math.max(0, rangeOf(rh) - 14) * 3;       // stretch
    if (lh.length && Math.max(...lh) >= 72) c += (Math.max(...lh) - 71) * 1.2;        // left hand far up
    if (rh.length && Math.min(...rh) <= 52) c += (53 - Math.min(...rh)) * 1.2;        // right hand far down
    if (lh.length && rh.length && Math.min(...rh) - Math.max(...lh) < 1) c += 6;      // hands touching/crossing
    c += Math.abs((lh.length ? centre(lh) : 48) - 48) * 0.05 + Math.abs((rh.length ? centre(rh) : 72) - 72) * 0.05;
    if (prev) {
      const pms = prev.g.map((n) => n.midi), plh = pms.slice(0, prev.k), prh = pms.slice(prev.k);
      if (lh.length && plh.length) c += Math.abs(centre(lh) - centre(plh)) * 0.35;
      if (rh.length && prh.length) c += Math.abs(centre(rh) - centre(prh)) * 0.35;
      if (!lh.length && plh.length) c += 0.5;
      if (!rh.length && prh.length) c += 0.5;
    }
    return c;
  };
  const best: number[][] = [], from: number[][] = [];
  groups.forEach((g, i) => {
    best[i] = []; from[i] = [];
    for (let k = 0; k <= g.length; k++) {
      if (i === 0) { best[i][k] = cost(g, k, null); from[i][k] = 0; continue; }
      let bc = Infinity, bj = 0;
      for (let j = 0; j <= groups[i - 1].length; j++) {
        const c = best[i - 1][j] + cost(g, k, { k: j, g: groups[i - 1] });
        if (c < bc) { bc = c; bj = j; }
      }
      best[i][k] = bc; from[i][k] = bj;
    }
  });
  let k = best[groups.length - 1].indexOf(Math.min(...best[groups.length - 1]));
  for (let i = groups.length - 1; i >= 0; i--) {
    groups[i].forEach((n, idx) => out.set(n, idx < k ? 2 : 1));
    k = from[i][k];
  }
  return out;
}


/** A performed sustain pedal flutters (half-pedalling, re-pedalling on every chord): merge gaps under a beat and drop blips. */
export function mergePedals(r: { start: number; end: number }[]): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x.start - last.end < 1) last.end = x.end; else out.push({ ...x });
  }
  return out.filter((x) => x.end - x.start >= 1.5);
}

ANNEXE C — src/core/quantize.ts
/**
 * Adaptive quantization for performed (unquantized) MIDI: finds the underlying pulse (the shortest common note value),
 * follows tempo drift/rubato with a phase-locked loop and maps every time to a clean binary grid.
 */
export interface TimeMap {
  /** Length of the written quarter note, in input beats (1 = the file's beat is already a quarter). */
  quarter: number;
  /** Maps an input time (beats) to a score beat on the pulse grid. */
  toBeat: (t: number) => number;
  /** Pulse in output beats (0.25 = sixteenth). */
  pulse: number;
  /** Share of onsets that landed within 25 % of a pulse of the grid (before snapping). */
  fit: number;
  /** Time (input beats) of the first onset, i.e. the downbeat. */
  origin: number;
}

/** Most common spacing between successive different onsets (kernel mode, 0.06–0.6 beat). */
export function estimatePulse(starts: number[]): number | null {
  const s = Array.from(new Set(starts.map((x) => Math.round(x * 1000) / 1000))).sort((a, b) => a - b);
  const iois: number[] = [];
  for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; if (d >= 0.05 && d <= 0.7) iois.push(d); }
  if (iois.length < 20) return null;
  let best = 0, bestScore = 0;
  for (let p = 0.07; p <= 0.6; p += 0.002) {
    let sc = 0;
    for (const d of iois) {
      const m = Math.max(1, Math.round(d / p));
      if (m > 8) continue;
      const e = Math.abs(d - m * p) / p;
      if (e < 0.18) sc += (1 - e / 0.18) / Math.sqrt(m);
    }
    // prefer the larger pulse among near-equal scores only when it explains the data (avoid sub-harmonics)
    sc *= 1 + p * 0.08;
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  // refine: mean of IOIs that equal a single pulse
  const near = iois.filter((d) => Math.abs(d - best) / best < 0.2);
  return near.length ? near.reduce((a, b) => a + b, 0) / near.length : best;
}

export function buildTimeMap(starts: number[], rawEnds: number[] = []): TimeMap | null {
  const P = estimatePulse(starts);
  if (!P) return null;
  const sorted = Array.from(new Set(starts.map((x) => Math.round(x * 1000) / 1000))).sort((a, b) => a - b);
  const origin = sorted[0];
  // 16th pulse when the file's beat is not a quarter (e.g. performance recorded against a wrong tempo)
  const binary = [0.0625, 0.125, 0.25, 0.5, 1].some((b) => Math.abs(P - b) / b < 0.08);
  const pulseOut = P < 0.35 ? 0.25 : 0.5;
  const quarter = binary ? 1 : P / pulseOut;
  const period0 = binary ? (P < 0.35 ? 0.25 : 0.5) : P;
  // PLL over onsets
  let period = period0, ref = origin, refIdx = 0, near = 0;
  const anchors: { t: number; k: number }[] = [{ t: origin, k: 0 }];
  for (let i = 1; i < sorted.length; i++) {
    const t = sorted[i];
    const kf = refIdx + (t - ref) / period;
    const k = Math.round(kf);
    const err = (kf - k) * period; // time error
    if (Math.abs(kf - k) < 0.25) near++;
    if (k <= anchors[anchors.length - 1].k) { anchors.push({ t, k: anchors[anchors.length - 1].k + 1e-6 }); continue; }
    const dk = k - refIdx;
    // adapt the period slowly, the phase quickly
    if (dk > 0 && Math.abs(kf - k) < 0.35) { period += (err / dk) * -0.15; period = Math.min(period0 * 1.35, Math.max(period0 * 0.7, period)); }
    ref = t - err * 0.0; refIdx = k;
    anchors.push({ t, k });
  }
  void rawEnds;
  const ks = anchors.map((a) => a.k), ts = anchors.map((a) => a.t);
  const toBeat = (t: number) => {
    let lo = 0, hi = ts.length - 1;
    if (t <= ts[0]) return (ks[0] + (t - ts[0]) / period0) * pulseOut;
    if (t >= ts[hi]) return (ks[hi] + (t - ts[hi]) / period) * pulseOut;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (ts[mid] <= t) lo = mid; else hi = mid; }
    const f = (t - ts[lo]) / Math.max(1e-9, ts[hi] - ts[lo]);
    return (ks[lo] + f * (ks[hi] - ks[lo])) * pulseOut;
  };
  return { quarter, toBeat, pulse: pulseOut, fit: near / Math.max(1, sorted.length - 1), origin };
}

ANNEXE D — src/core/musicxml-import.ts
import { neighbour } from './ornaments';
import { buildTempoMap, tempoWord, type TempoEvent } from './tempo';
import { unzipSync, strFromU8 } from 'fflate';
import { pedalRanges } from './types';
import { validatePiece, pieceConfidence } from './score-data';
import type { KeyChange, Measure, Mode, Note, Piece, Rest, ScoreMark, Staff, TimeChange } from './types';
import type { ImportMeta } from './midi-import';

const STEP: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const kids = (el: Element, name: string): Element[] => Array.from(el.children).filter((c) => c.localName === name);
const kid = (el: Element, name: string): Element | undefined => kids(el, name)[0];
const txt = (el: Element | undefined | null): string => (el?.textContent ?? '').trim();
const num = (el: Element | undefined | null, d = 0): number => {
  const v = parseFloat(txt(el));
  return Number.isFinite(v) ? v : d;
};

/** Extract the score XML from a compressed .mxl container. */
export function unzipMxl(data: Uint8Array): string {
  const files = unzipSync(data);
  const container = files['META-INF/container.xml'];
  let rootPath: string | undefined;
  if (container) {
    const m = /full-path="([^"]+)"/.exec(strFromU8(container));
    if (m) rootPath = m[1];
  }
  if (!rootPath || !files[rootPath]) {
    rootPath = Object.keys(files).find((n) => /\.(xml|musicxml)$/i.test(n) && !n.startsWith('META-INF'));
  }
  if (!rootPath) throw new Error('This .mxl file does not contain a score.');
  return strFromU8(files[rootPath]);
}

export function parseMxl(data: Uint8Array, meta: ImportMeta = {}): Piece {
  return parseMusicXml(unzipMxl(data), meta);
}

const TEMPO_WORDS: [RegExp, number][] = [[/larghissimo|grave/i, 40], [/largo/i, 50], [/lento/i, 56], [/adagio/i, 66], [/andante/i, 76], [/moderato/i, 108], [/allegretto/i, 100], [/allegro/i, 120], [/vivace/i, 160], [/presto/i, 180]];
const DYN: Record<string, number> = { ppp: 0.25, pp: 0.35, p: 0.48, mp: 0.6, mf: 0.7, f: 0.82, ff: 0.92, fff: 1, sf: 0.95, sfz: 0.95, fz: 0.95 };
interface RawNote { note: Note; tieOpen: boolean }

export function parseMusicXml(xml: string, meta: ImportMeta = {}): Piece {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('This file is not valid MusicXML.');
  const root = doc.documentElement;
  if (root.localName !== 'score-partwise') {
    throw new Error('Only "score-partwise" MusicXML is supported (export again from your notation software).');
  }

  const title = txt(root.querySelector('work > work-title')) || txt(root.querySelector('movement-title')) || meta.title || 'Untitled score';
  const composer =
    txt(Array.from(root.querySelectorAll('identification > creator')).find((c) => c.getAttribute('type') === 'composer')) || meta.composer || '';

  const parts = kids(root, 'part');
  if (!parts.length) throw new Error('No parts found in this score.');

  let keyFifths = 0, mode: Mode = 'major', haveKey = false;
  let timeSig: [number, number] = [4, 4], haveTime = false;
  let bpm = 0;

  const measures: Measure[] = [];
  const notes: Note[] = [];
  const wedges: { type: string; start: number; end: number }[] = [];
  const tempoEvents: TempoEvent[] = [];
  const marks: ScoreMark[] = [];
  const suspect: number[] = [];
  let modeSeen = false;
  let nextId = 0;
  const keyChanges: KeyChange[] = [], timeChanges: TimeChange[] = [], rests: Rest[] = [];
  const absoluteTempo: { beat: number; bpm: number; words?: string }[] = [];
  const repeatJumps: { from: number; to: number; id: string }[] = [];
  const openSlurs = new Map<string, Note[]>();
  const allSlurNotes = new Set<Note>();

  const partStaves = parts.map((p) => {
    const st = p.querySelector('attributes > staves');
    return st ? num(st, 1) : 1;
  });

  const pedalEvents: { beat: number; type: 'down' | 'up' | 'change' }[] = [];
  parts.forEach((part, pi) => {
    let divisions = 1;
    let cursor = 0; // in quarter-note beats, relative to the start of the part
    let curTime: [number, number] = [4, 4];
    let curVel = 0.7;
      let graceBuf: number[] = [];
      let wedgeOpen: { type: string; start: number } | null = null;
    const open = new Map<string, Note>();
    const mEls = kids(part, 'measure');
    let measureStartBeat = 0;

    mEls.forEach((m, mi) => {
      const mStartDiv = cursor;
      let lastStart = cursor;
      let maxCursor = cursor;
      const implicit = m.getAttribute('implicit') === 'yes';

      for (const ch of Array.from(m.children)) {
        const tag = ch.localName;
        if (tag === 'attributes') {
          const d = kid(ch, 'divisions');
          if (d) divisions = num(d, divisions) || divisions;
          const key = kid(ch, 'key');
          if (key && pi === 0) {
            keyFifths = num(kid(key, 'fifths'), 0);
            const rawMode = txt(kid(key, 'mode'));
            mode = rawMode === 'minor' ? 'minor' : 'major';
            modeSeen = !!rawMode;
            keyChanges.push({ beat: cursor, fifths: keyFifths, mode: (rawMode || 'major') as KeyChange['mode'], confidence: rawMode ? .95 : .65 });
            haveKey = true;
          }
          const time = kid(ch, 'time');
          if (time) {
            curTime = [num(kid(time, 'beats'), 4), num(kid(time, 'beat-type'), 4)];
            if (pi === 0) { timeSig = haveTime ? timeSig : curTime; timeChanges.push({ beat: cursor, signature: curTime, pickup: m.getAttribute('implicit') === 'yes' }); haveTime = true; }
          }
        } else if (tag === 'direction') {
          { const offD = num(kid(ch, 'offset'), 0) / divisions; for (const dn of Array.from(ch.querySelectorAll('dynamics > *'))) { const tg = dn.tagName.toLowerCase(); const v = DYN[tg]; if (v) curVel = v; const label = tg === 'other-dynamics' ? (dn.textContent ?? '').trim() : tg; if (label && pi === 0) marks.push({ beat: cursor + offD, kind: 'dyn', text: label }); } }
          if (true) {
            const off = num(kid(ch, 'offset'), 0) / divisions;
            for (const pd of Array.from(ch.querySelectorAll('pedal'))) {
              const ty = pd.getAttribute('type');
              if (ty === 'start') pedalEvents.push({ beat: cursor + off, type: 'down' });
              else if (ty === 'stop') pedalEvents.push({ beat: cursor + off, type: 'up' });
              else if (ty === 'change') pedalEvents.push({ beat: cursor + off, type: 'change' });
            }
          }
          if (true) {
            const off2 = num(kid(ch, 'offset'), 0) / divisions;
            for (const w of Array.from(ch.querySelectorAll('words'))) {
              const txt = (w.textContent ?? '').trim();
              if (/^ped\.?$/i.test(txt)) pedalEvents.push({ beat: cursor + off2, type: 'change' });
              else if (txt === '*' || txt === '✱') pedalEvents.push({ beat: cursor + off2, type: 'up' });
              if (txt && pi === 0 && !/^ped\.?$/i.test(txt) && txt !== '*' && txt !== '✱') marks.push({ beat: cursor + off2, kind: 'text', text: txt.replace(/\.{2,}/g, '.').replace(/\s+/g, ' ') });
              const tw = tempoWord(txt);
              if (tw && pi === 0) tempoEvents.push({ beat: cursor + off2, ...tw });
            }
          }
          if (!bpm) { const wtxt = Array.from(ch.querySelectorAll('words')).map((w) => w.textContent ?? '').join(' '); const hit = TEMPO_WORDS.find(([re]) => re.test(wtxt)); if (hit && !ch.querySelector('metronome')) bpm = hit[1]; }
          for (const wg of Array.from(ch.querySelectorAll('wedge'))) { const ty = wg.getAttribute('type'); if (ty === 'crescendo' || ty === 'diminuendo') wedgeOpen = { type: ty, start: cursor }; else if (ty === 'stop' && wedgeOpen) { wedges.push({ type: wedgeOpen.type, start: wedgeOpen.start, end: cursor }); wedgeOpen = null; } }
          const sdyn = ch.querySelector('sound[dynamics]');
          if (sdyn) { const d = parseFloat(sdyn.getAttribute('dynamics') || '0'); if (d > 0) curVel = Math.min(1, d / 127 * 1.1); }
          const snd = ch.querySelector('sound[tempo]');
          if (snd) { const value = parseFloat(snd.getAttribute('tempo') || '0'); if (value > 0) { absoluteTempo.push({ beat: cursor, bpm: value, words: Array.from(ch.querySelectorAll('words')).map((w) => txt(w)).join(' ') }); if (!bpm) bpm = value; } }
          const met = ch.querySelector('metronome');
          if (met && !bpm) {
            const unit = txt(kid(met, 'beat-unit'));
            const pm = num(kid(met, 'per-minute'), 0);
            const f = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25 }[unit] ?? 1;
            const dot = kid(met, 'beat-unit-dot') ? 1.5 : 1;
            if (pm) bpm = pm * f * dot;
          }
        } else if (tag === 'backup') {
          cursor -= num(kid(ch, 'duration')) / divisions;
        } else if (tag === 'forward') {
          cursor += num(kid(ch, 'duration')) / divisions;
          maxCursor = Math.max(maxCursor, cursor);
        } else if (tag === 'note') {
          if (kid(ch, 'grace')) {
            const gp = kid(ch, 'pitch');
            if (gp) graceBuf.push((num(kid(gp, 'octave'), 4) + 1) * 12 + (STEP[txt(kid(gp, 'step'))] ?? 0) + num(kid(gp, 'alter'), 0));
            continue;
          }
          const dur = num(kid(ch, 'duration')) / divisions;
          if (kid(ch, 'rest')) {
            rests.push({ id: rests.length, start: cursor, dur, staff: num(kid(ch, 'staff'), 1) >= 2 ? 2 : 1, voice: pi * 10 + num(kid(ch, 'voice'), 1), measure: mi });
          }
          const isChord = !!kid(ch, 'chord');
          const startDiv = isChord ? lastStart : cursor;
          if (!isChord) lastStart = cursor;
          const pitch = kid(ch, 'pitch');
          if (pitch && !kid(ch, 'rest')) {
            const midi = (num(kid(pitch, 'octave'), 4) + 1) * 12 + (STEP[txt(kid(pitch, 'step'))] ?? 0) + num(kid(pitch, 'alter'), 0);
            const staffNum = num(kid(ch, 'staff'), 1);
            const voice = pi * 10 + num(kid(ch, 'voice'), 1);
            const staff: Staff =
              parts.length === 1
                ? (staffNum >= 2 ? 2 : 1)
                : partStaves[pi] >= 2
                  ? (staffNum >= 2 ? 2 : 1)
                  : pi < Math.ceil(parts.length / 2) ? 1 : 2;
            const ties = kids(ch, 'tie').map((t) => t.getAttribute('type'));
            const key = `${voice}:${staff}:${midi}`;
            const startBeat = startDiv;
            const durBeat = dur;
            const prev = open.get(key);
            if (ties.includes('stop') && prev && Math.abs(prev.start + prev.dur - startBeat) < 1e-3) {
              prev.dur += durBeat;
              if (!ties.includes('start')) open.delete(key);
            } else {
              const arts = Array.from(ch.querySelectorAll('articulations > *')).map((a) => a.tagName.toLowerCase());
              const nd = parseFloat(ch.getAttribute('dynamics') || '0');
              let vel = nd > 0 ? Math.min(1, nd / 90 * 0.7) : curVel;
              if (arts.includes('accent') || arts.includes('strong-accent')) vel = Math.min(1, vel * 1.25);
              const acc = txt(kid(ch, 'accidental'));
              const n: Note = { id: nextId++, midi, start: startBeat, dur: durBeat, staff, voice, measure: mi, vel, stac: arts.includes('staccato') || arts.includes('staccatissimo'), spelling: { step: txt(kid(pitch, 'step')), alter: num(kid(pitch, 'alter')), octave: num(kid(pitch, 'octave'), 4) }, accidental: acc === 'sharp' ? 'sharp' : acc === 'flat' ? 'flat' : acc === 'natural' ? 'natural' : undefined };
              const tup = kid(ch, 'time-modification');
              if (tup) n.tuplet = { actual: num(kid(tup, 'actual-notes'), 3), normal: num(kid(tup, 'normal-notes'), 2), id: ch.querySelector('tuplet')?.getAttribute('number') ?? '1' };
              const finger = txt(ch.querySelector('technical > fingering'));
              if (/^[1-5]$/.test(finger)) n.fingering = +finger;
              const clef = Array.from(m.querySelectorAll('clef')).find((c) => num(kid(c, 'number'), 1) === staffNum);
              if (clef) n.clef = txt(kid(clef, 'sign')) + txt(kid(clef, 'line'));
              if (ties.length) n.tieIds = [];
              const stacc = arts.includes('staccato'), tenu = arts.includes('tenuto');
              if (arts.includes('staccatissimo')) n.len = 0.25;
              else if (stacc && tenu) n.len = 0.75;
              else if (stacc) n.len = 0.5;
              else if (tenu || ch.querySelector('slur')) n.len = 1;
              if (arts.includes('marcato') || arts.includes('strong-accent')) n.vel = Math.min(1, (n.vel ?? 0.7) * 1.1);
              if (ch.querySelector('fermata')) n.len = 1.5;
              const art: string[] = [];
              if (arts.includes('accent')) art.push('accent');
              if (arts.includes('staccato')) art.push('stac');
              if (arts.includes('staccatissimo')) art.push('stacc2');
              if (arts.includes('tenuto')) art.push('tenuto');
              if (arts.includes('strong-accent') || arts.includes('marcato')) art.push('marcato');
              if (ch.querySelector('fermata')) art.push('fermata');
              if (art.length) n.art = art;
              if (ch.querySelector('ornaments > trill-mark')) { n.trill = true; n.upper = neighbour(midi, keyFifths, 1); }
              if (ch.querySelector('ornaments > mordent')) { n.mord = -1; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (ch.querySelector('ornaments > inverted-mordent')) { n.mord = 1; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (ch.querySelector('ornaments > inverted-turn')) { n.turn = true; n.inv = true; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              const trm = ch.querySelector('ornaments > tremolo');
              if (trm && (trm.getAttribute('type') ?? 'single') === 'single') n.trem = Math.max(1, Math.min(4, parseInt(trm.textContent || '3', 10) || 3));
              if (ch.querySelector('notations > arpeggiate')) n.arp = true;
              if (ch.querySelector('ornaments > turn')) { n.turn = true; n.upper = neighbour(midi, keyFifths, 1); n.lower = neighbour(midi, keyFifths, -1); }
              if (graceBuf.length) { n.grace = graceBuf; graceBuf = []; }
              notes.push(n);
              if (ties.includes('start')) open.set(key, n);
              for (const sl of Array.from(ch.querySelectorAll('slur'))) {
                const id = sl.getAttribute('number') ?? '1';
                if (sl.getAttribute('type') === 'start') { n.slurIds = []; openSlurs.set(id, [...(openSlurs.get(id) ?? []), n]); }
                else if (sl.getAttribute('type') === 'stop') { const start = openSlurs.get(id)?.pop(); if (start) { n.slurIds = [...(n.slurIds ?? []), start.id]; start.slurIds = [...(start.slurIds ?? []), n.id]; } }
                allSlurNotes.add(n);
              }
            }
          }
          if (!isChord) {
            cursor += dur;
            maxCursor = Math.max(maxCursor, cursor);
          }
        }
      }

      const endDiv = Math.max(cursor, maxCursor);
      if (pi === 0) {
        const nominal = (curTime[0] * 4) / curTime[1];
        const contentLen = endDiv - mStartDiv;
        const length = implicit || contentLen > nominal + 1e-6 ? contentLen : Math.max(nominal, contentLen);
        if (!implicit && mi > 0 && mi < mEls.length - 1 && Math.abs(contentLen - nominal) > 1e-3) suspect.push(mi);
        measures.push({ index: mi, number: m.getAttribute('number') ?? String(mi + 1), start: measureStartBeat, length, timeSig: curTime });
        measureStartBeat += length;
      }
      // next measure begins where this one ended (parts stay aligned on measure boundaries)
      cursor = endDiv;
    });
  });

  // assign measure by position (robust when parts differ slightly)
  const measureOf = (b: number) => {
    let lo = 0, hi = measures.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (measures[mid].start <= b + 1e-6) lo = mid; else hi = mid - 1;
    }
    return lo;
  };
  notes.sort((a, b) => a.start - b.start || a.midi - b.midi);
  notes.forEach((n, i) => { n.id = i; n.measure = measureOf(n.start); });

  // crescendo / diminuendo hairpins: ramp loudness over the notes they span
  for (const w of wedges) for (const n of notes) if (n.start >= w.start - 1e-6 && n.start < w.end && w.end > w.start) {
    const pr = (n.start - w.start) / (w.end - w.start);
    n.vel = Math.max(0.15, Math.min(1, (n.vel ?? 0.7) + (w.type === 'crescendo' ? 1 : -1) * 0.3 * pr));
  }
  if (!modeSeen) {
    // no <mode>: trust the title, else guess from the lowest note of the first bar (relative-minor tonic = major tonic - 3)
    if (/minor|\bmoll\b|mineur|menor/i.test(title)) mode = 'minor';
    else if (!/major|\bdur\b|majeur|mayor/i.test(title)) {
      const first = notes.filter((n) => n.measure === 0);
      if (first.length) {
        const low = Math.min(...first.map((n) => n.midi)) % 12;
        const majTonic = (((keyFifths * 7) % 12) + 12) % 12;
        if (low === (majTonic + 9) % 12) mode = 'minor';
      }
    }
  }
  for (const w of wedges) marks.push({ beat: w.start, kind: 'wedge', end: w.end, cres: w.type === 'crescendo' });
  const tempoMap = tempoEvents.length ? buildTempoMap(tempoEvents, 4) : undefined;
  const partial: Piece = {
    id: meta.id ?? `xml-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    title,
    composer,
    source: 'musicxml',
    notes,
    measures,
    bpm: Math.round(bpm) || 100,
    keyFifths,
    mode,
    timeSig,
    musicXml: xml,
    keyChanges, timeChanges, absoluteTempo: absoluteTempo.length ? absoluteTempo : undefined,
    rests: rests.length ? rests : undefined,
    repeats: repeatJumps.length ? { jumps: repeatJumps } : undefined,
    pedals: pedalRanges(pedalEvents, measures.length ? measures[measures.length - 1].start + measures[measures.length - 1].length : 0),
    license: meta.license,
    tempoMap,
    marks: marks.length ? marks : undefined,
    suspect: suspect.length ? suspect : undefined,
  };
  const validation = validatePiece(partial);
  const suspectAll = [...new Set([...(partial.suspect ?? []), ...validation.filter((v) => v.code === 'duration').map((v) => v.measure).filter((x): x is number => x !== undefined)])];
  return { ...partial, validation, confidence: pieceConfidence({ ...partial, suspect: suspectAll }), suspect: suspectAll.length ? suspectAll : undefined };
}

export type { RawNote };

ANNEXE E — electron/main.cjs (gestionnaire OMR et shell complets)
const { app, BrowserWindow, session, shell, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

function findAudiveris() {
  const candidates = [process.env.AUDIVERIS_EXE, 'C:\\Program Files\\Audiveris\\Audiveris.exe', 'C:\\Program Files (x86)\\Audiveris\\Audiveris.exe', path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Audiveris', 'Audiveris.exe')].filter(Boolean);
  return candidates.find((x) => fs.existsSync(x)) || null;
}
function findMxl(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findMxl(f); if (r) return r; }
    else if (/\.(mxl|xml|musicxml)$/i.test(e.name) && !/\.omr$/i.test(e.name)) return f;
  }
  return null;
}
const jobs = new Map();
let nextJob = 0;
ipcMain.handle('noteo:omr-cancel', (_e, id) => {
  const job = jobs.get(id);
  if (!job) return false;
  job.cancelled = true;
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(job.child.pid), '/T', '/F'], { windowsHide: true });
  else job.child.kill('SIGTERM');
  return true;
});
ipcMain.handle('noteo:omr', async (event, bytes) => {
  const exe = findAudiveris();
  const log = path.join(os.tmpdir(), 'noteo-omr.log');
  if (!exe) throw new Error('Audiveris is not installed. Expected: C:\\Program Files\\Audiveris\\Audiveris.exe (or set AUDIVERIS_EXE). Install: https://github.com/Audiveris/audiveris');
  const inputBytes = Buffer.from(bytes);
  if (inputBytes.length < 8 || inputBytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('This file is corrupt or is not a PDF.');
  if (/\/Encrypt\b/.test(inputBytes.subarray(0, Math.min(inputBytes.length, 1024 * 1024)).toString('latin1'))) throw new Error('This PDF is encrypted. Save an unencrypted copy before importing it.');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noteo-omr-'));
  const input = path.join(dir, 'score.pdf'), out = path.join(dir, 'out');
  fs.writeFileSync(input, inputBytes);
  const id = ++nextJob;
  try {
    await new Promise((resolve, reject) => {
      const child = spawn(exe, ['-batch', '-export', '-output', out, input], { windowsHide: true });
      const job = { child, cancelled: false };
      jobs.set(id, job);
      const stream = fs.createWriteStream(log);
      let tail = '', total = 0;
      const read = (chunk) => {
        const text = String(chunk); stream.write(text); tail = (tail + '\n' + text).slice(-12000);
        const count = /Book\s+\d+\s+\|\s+(\d+) sheets in/.exec(text);
        if (count) total = +count[1];
        const re = /#(\d+)[\]\s]/g;
        let match, page = 0;
        while ((match = re.exec(text))) page = Math.max(page, +match[1]);
        if (page && !event.sender.isDestroyed()) event.sender.send('noteo:omr-progress', { id, page, total, phase: 'recognition' });
      };
      child.stdout.on('data', read); child.stderr.on('data', read);
      child.on('error', (err) => { stream.end(); reject(new Error(`Could not start Audiveris: ${err.message} [log: ${log}]`)); });
      child.on('close', (code, signal) => {
        stream.end(); jobs.delete(id);
        if (job.cancelled) return reject(new Error('PDF recognition cancelled.'));
        if (code !== 0) return reject(new Error(`Audiveris stopped (code ${code ?? signal ?? '?'}): ${tail.split('\n').filter((l) => /ERROR|FATAL|Exception|Error/.test(l)).slice(-5).join(' | ') || tail.split('\n').filter(Boolean).slice(-4).join(' | ')} [log: ${log}]`));
        resolve();
      });
    });
    const f = fs.existsSync(out) ? findMxl(out) : null;
    if (!f) throw new Error(`Audiveris found no exportable score in this PDF. [log: ${log}]`);
    return { name: path.basename(f), data: fs.readFileSync(f), log };
  } finally {
    jobs.delete(id);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 900, minHeight: 640, backgroundColor: '#3b1c5a', title: 'Noteo', icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  const ses = session.defaultSession;
  const allowed = new Set(['midi', 'midiSysex', 'media', 'audioCapture']);
  ses.setPermissionRequestHandler((_wc, permission, cb) => cb(allowed.has(permission)));
  ses.setPermissionCheckHandler((_wc, permission) => allowed.has(permission));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  if (process.env.NOTEO_DEV_URL) win.loadURL(process.env.NOTEO_DEV_URL);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => {
  for (const { child } of jobs.values()) child.kill();
  if (process.platform !== 'darwin') app.quit();
});

ANNEXE F — src/ui/app.ts:234–303 (orchestration UI, méthodes complètes)
  // ---------------------------------------------------------------- library
  library() {
    this.view = () => this.library();
    const err = h('p', { class: 'err' });
    const file = h('input', { type: 'file', accept: '.mid,.midi,.xml,.musicxml,.mxl,.pdf', style: { display: 'none' }, onchange: async (e: Event) => {
      const f = (e.target as HTMLInputElement).files?.[0];
      if (!f) return;
      err.textContent = '';
      try { const bytes = new Uint8Array(await f.arrayBuffer()); if (/\.pdf$/i.test(f.name)) await this.importPdf(f.name, bytes); else this.importFile(f.name, bytes); } catch (ex) { err.textContent = t('lib.error', { msg: (ex as Error).message }); }
    } });
    const body = h('div', { class: 'page' },
      h('div', { class: 'row between' }, h('h2', {}, t('lib.title')), h('button', { class: 'primary', onclick: () => file.click() }, '＋ ' + t('lib.import'))),
      file, h('p', { class: 'dim' }, t('lib.import.hint')), err,
      h('h3', {}, t('lib.mine')),
      this.imports.length ? h('div', { class: 'cards' }, ...this.imports.map((p) => h('div', {}, this.pieceCard(p), h('button', { class: 'ghost', onclick: () => { this.imports = this.imports.filter((x) => x.id !== p.id); saveImports(this.imports); this.library(); } }, t('lib.remove'))))) : h('p', { class: 'dim' }, t('lib.empty')),
      h('h3', {}, t('lib.builtin')),
      h('div', { class: 'cards' }, ...LIBRARY.map((p) => this.pieceCard(p))));
    this.shell('library', body);
  }

  /** PDF score -> playable piece through Audiveris (desktop app); falls back to just showing the PDF. */
  async importPdf(name: string, data: Uint8Array) {
    const base = name.replace(/\.[^.]+$/, '');
    const omr = (window as unknown as { noteoDesktop?: { omr?: (b: Uint8Array) => Promise<{ name: string; data: Uint8Array }> } }).noteoDesktop?.omr;
    if (!omr) { this.openPdf(base, data); return; }
    this.toast('🎼 ' + t('lib.omr', { name: base }), 'info', 600000);
    try {
      const r = await omr(data);
      this.toast('✓ ' + base, 'good', 2500);
      this.importFile(base + '.' + (r.name.split('.').pop() ?? 'mxl'), new Uint8Array(r.data));
      const bad = this.imports[0]?.suspect;
      if (bad?.length) this.toast(t('lib.omrbad', { n: bad.length, list: bad.slice(0, 8).map((x) => x + 1).join(', ') }), 'bad', 12000);
    } catch (e) {
      // no silent fallback: say what went wrong (the PDF is not opened as a plain document)
      this.toast(t('lib.omrfail', { msg: String((e as Error).message ?? e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '') }), 'bad', 15000);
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
    const ext = name.split('.').pop()!.toLowerCase();
    let piece: Piece;
    if (ext === 'pdf') { this.openPdf(base, data); return; }
    if (ext === 'mid' || ext === 'midi') piece = parseMidi(data, { title: base });
    else if (ext === 'mxl') piece = parseMxl(data, { title: base });
    else piece = parseMusicXml(new TextDecoder().decode(data), { title: base });
    piece = { ...piece, id: 'imp-' + Date.now().toString(36), title: piece.title && piece.title !== 'Untitled' ? piece.title : base, musicXml: undefined };
    this.imports = [piece, ...this.imports];
    saveImports(this.imports);
    this.library();
    this.toast(`✓ ${piece.title}`, 'good');
  }

  // ---------------------------------------------------------------- piece intro
  intro(p: Piece) {
    this.view = () => this.intro(p);
    const d = difficulty(p);
    const acc = p.keyFifths === 0 ? t('intro.none') : p.keyFifths > 0 ? t('intro.sharps', { n: p.keyFifths }) : t('intro.flats', { n: -p.keyFifths });

ANNEXE G — src/core/evaluator.ts
import type { Note, Piece, PlayedEvent } from './types';

export type NoteStatus = 'perfect' | 'good' | 'early' | 'late' | 'missed' | 'wrong';

export interface Tolerances {
  /** within this many ms the note counts as perfectly on time */
  perfect: number;
  /** still considered correct rhythm */
  good: number;
  /** beyond this a matching note is flagged early/late (up to matchWindow) */
  matchWindow: number;
}

export interface LevelPreset {
  id: string;
  tol: Tolerances;
  requireTiming: boolean;
  passPitch: number;
  passRhythm: number;
}

export const PRESETS: Record<string, LevelPreset> = {
  rookie: { id: 'rookie', tol: { perfect: 90, good: 180, matchWindow: 450 }, requireTiming: false, passPitch: 0.8, passRhythm: 0 },
  apprentice: { id: 'apprentice', tol: { perfect: 80, good: 150, matchWindow: 400 }, requireTiming: true, passPitch: 0.85, passRhythm: 0.55 },
  intermediate: { id: 'intermediate', tol: { perfect: 65, good: 120, matchWindow: 350 }, requireTiming: true, passPitch: 0.9, passRhythm: 0.7 },
  advanced: { id: 'advanced', tol: { perfect: 55, good: 100, matchWindow: 320 }, requireTiming: true, passPitch: 0.93, passRhythm: 0.78 },
  pro: { id: 'pro', tol: { perfect: 45, good: 85, matchWindow: 300 }, requireTiming: true, passPitch: 0.95, passRhythm: 0.85 },
  virtuoso: { id: 'virtuoso', tol: { perfect: 40, good: 70, matchWindow: 280 }, requireTiming: true, passPitch: 0.97, passRhythm: 0.9 },
  maestro: { id: 'maestro', tol: { perfect: 30, good: 55, matchWindow: 250 }, requireTiming: true, passPitch: 0.98, passRhythm: 0.94 },
};

export interface EvalOptions {
  bpm: number;
  /** ms timestamp on the played-events clock that corresponds to regionStartBeat */
  t0: number;
  regionStartBeat: number;
  regionEndBeat: number;
  preset: LevelPreset;
  /** limit evaluation to one hand */
  hand?: 1 | 2 | 'both';
}

export interface NoteResult {
  note: Note;
  status: NoteStatus;
  /** played minus expected, in ms (positive = late) */
  deltaMs: number | null;
  playedMidi?: number;
}

export interface Fault {
  measure: number;
  beatInMeasure: number;
  kind: 'early' | 'late' | 'wrong' | 'missed';
  deltaMs?: number;
  expectedMidi: number;
  playedMidi?: number;
}

export interface EvalReport {
  results: NoteResult[];
  extras: PlayedEvent[];
  pitchAccuracy: number;
  rhythmScore: number;
  overall: number;
  avgAbsDeltaMs: number;
  /** ms of drift per beat: positive = dragging, negative = rushing */
  driftMsPerBeat: number;
  trend: 'steady' | 'rushing' | 'dragging';
  faults: Fault[];
  faultMeasures: number[];
  passed: boolean;
}

export function expectedTime(note: Note, o: Pick<EvalOptions, 'bpm' | 't0' | 'regionStartBeat'>): number {
  return o.t0 + ((note.start - o.regionStartBeat) * 60000) / o.bpm;
}

export function evaluate(piece: Piece, played: PlayedEvent[], o: EvalOptions): EvalReport {
  const win = o.preset.tol.matchWindow;
  const expected = piece.notes
    .filter((n) => n.start >= o.regionStartBeat - 1e-6 && n.start < o.regionEndBeat - 1e-6 && (!o.hand || o.hand === 'both' || n.staff === o.hand))
    .sort((a, b) => a.start - b.start || a.midi - b.midi);
  const events = [...played].sort((a, b) => a.time - b.time);
  const used = new Array(events.length).fill(false);
  const results: NoteResult[] = expected.map((note) => ({ note, status: 'missed' as NoteStatus, deltaMs: null }));

  // pass 1: right pitch, closest in time
  expected.forEach((note, i) => {
    const et = expectedTime(note, o);
    let best = -1, bestD = Infinity;
    events.forEach((e, j) => {
      if (used[j] || e.midi !== note.midi) return;
      const d = Math.abs(e.time - et);
      if (d <= win && d < bestD) { best = j; bestD = d; }
    });
    if (best >= 0) {
      used[best] = true;
      const delta = events[best].time - et;
      const ad = Math.abs(delta);
      results[i] = {
        note,
        deltaMs: delta,
        playedMidi: note.midi,
        status: ad <= o.preset.tol.perfect ? 'perfect' : ad <= o.preset.tol.good ? 'good' : delta < 0 ? 'early' : 'late',
      };
    }
  });
  // pass 2: wrong pitch near the expected time
  expected.forEach((note, i) => {
    if (results[i].status !== 'missed') return;
    const et = expectedTime(note, o);
    let best = -1, bestD = Infinity;
    events.forEach((e, j) => {
      if (used[j]) return;
      const d = Math.abs(e.time - et);
      if (d <= win && d < bestD) { best = j; bestD = d; }
    });
    if (best >= 0) {
      used[best] = true;
      results[i] = { note, status: 'wrong', deltaMs: events[best].time - et, playedMidi: events[best].midi };
    }
  });
  const extras = events.filter((_, j) => !used[j] && events[j].time >= o.t0 - win);

  const n = Math.max(1, expected.length);
  const correct = results.filter((r) => r.playedMidi === r.note.midi && r.status !== 'wrong').length;
  const pitchAccuracy = expected.length ? correct / n : 1;

  const timingScore = (r: NoteResult) => {
    if (r.status === 'perfect') return 1;
    if (r.status === 'good') return 0.8;
    if (r.status === 'early' || r.status === 'late') return Math.max(0, 1 - Math.abs(r.deltaMs ?? 0) / win) * 0.55;
    return 0;
  };
  const rhythmScore = expected.length ? results.reduce((s, r) => s + timingScore(r), 0) / n : 1;
  const matched = results.filter((r) => r.deltaMs !== null && r.status !== 'wrong');
  const avgAbs = matched.length ? matched.reduce((s, r) => s + Math.abs(r.deltaMs!), 0) / matched.length : 0;

  // drift = slope of delta against beat position
  let drift = 0;
  if (matched.length >= 4) {
    const xs = matched.map((r) => r.note.start), ys = matched.map((r) => r.deltaMs!);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let num = 0, den = 0;
    xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
    drift = den ? num / den : 0;
  }
  const trend = Math.abs(drift) < 8 ? 'steady' : drift < 0 ? 'rushing' : 'dragging';

  const faults: Fault[] = [];
  for (const r of results) {
    const m = piece.measures[r.note.measure];
    const base = { measure: r.note.measure, beatInMeasure: r.note.start - (m?.start ?? 0), expectedMidi: r.note.midi, playedMidi: r.playedMidi, deltaMs: r.deltaMs ?? undefined };
    if (r.status === 'wrong') faults.push({ ...base, kind: 'wrong' });
    else if (r.status === 'missed') faults.push({ ...base, kind: 'missed' });
    else if (r.status === 'early' || r.status === 'late') faults.push({ ...base, kind: r.status });
  }
  const counts = new Map<number, number>();
  faults.forEach((f) => counts.set(f.measure, (counts.get(f.measure) ?? 0) + 1));
  const faultMeasures = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([m]) => m);

  const penalty = Math.min(0.2, extras.length * 0.02);
  const overall = Math.max(0, pitchAccuracy * (o.preset.requireTiming ? 0.6 : 1) + (o.preset.requireTiming ? rhythmScore * 0.4 : 0) - penalty);
  const passed = pitchAccuracy >= o.preset.passPitch && (!o.preset.requireTiming || rhythmScore >= o.preset.passRhythm);

  return { results, extras, pitchAccuracy, rhythmScore, overall, avgAbsDeltaMs: avgAbs, driftMsPerBeat: drift, trend, faults, faultMeasures, passed };
}

/** The bar range worth rehearsing next: the worst measure, widened by one neighbour if short. */
export function weakestSpan(report: EvalReport, piece: Piece, maxBars = 2): { startMeasure: number; endMeasure: number } | null {
  if (!report.faultMeasures.length) return null;
  const worst = report.faultMeasures[0];
  const faultSet = new Set(report.faultMeasures);
  let a = worst, b = worst;
  while (b - a + 1 < maxBars) {
    if (faultSet.has(b + 1) && b + 1 < piece.measures.length) b++;
    else if (faultSet.has(a - 1) && a - 1 >= 0) a--;
    else break;
  }
  return { startMeasure: a, endMeasure: b };
}

/** Beginner "wait mode": the piece waits for the right notes, no timing. */
export class WaitSession {
  private groups: number[][];
  private pos = 0;
  private held = new Set<number>();
  mistakes = 0;
  constructor(notes: Note[]) {
    const sorted = [...notes].sort((a, b) => a.start - b.start || a.midi - b.midi);
    const map = new Map<number, number[]>();
    for (const n of sorted) {
      const k = Math.round(n.start * 1000);
      map.set(k, [...(map.get(k) ?? []), n.midi]);
    }
    this.groups = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  }
  get done() { return this.pos >= this.groups.length; }
  get position() { return this.pos; }
  get total() { return this.groups.length; }
  get expected(): number[] { return this.groups[this.pos] ?? []; }
  press(midi: number): { correct: boolean; advanced: boolean; done: boolean } {
    if (this.done) return { correct: false, advanced: false, done: true };
    const exp = this.groups[this.pos];
    if (!exp.includes(midi)) {
      this.mistakes++;
      this.held.clear();
      return { correct: false, advanced: false, done: false };
    }
    this.held.add(midi);
    if (exp.every((m) => this.held.has(m))) {
      this.pos++;
      this.held.clear();
      return { correct: true, advanced: true, done: this.done };
    }
    return { correct: true, advanced: false, done: false };
  }
}

ANNEXE H — src/core/analysis.ts:1–60 (calcul tonalité complet)
import type { Mode, Note, Piece } from './types';
import { pieceDurationBeats } from './types';

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** Sharps/flats count for a tonic pitch class. */
export function pcToFifths(pc: number, mode: Mode): number {
  const majorPc = mode === 'major' ? pc : (pc + 3) % 12;
  let f = (majorPc * 7) % 12;
  if (f > 6) f -= 12;
  return f;
}

export function fifthsToTonicPc(fifths: number, mode: Mode): number {
  const majorPc = (((fifths * 7) % 12) + 12) % 12;
  return mode === 'major' ? majorPc : (majorPc + 9) % 12;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export function noteName(pc: number, fifths: number): string {
  return (fifths < 0 ? FLAT_NAMES : SHARP_NAMES)[((pc % 12) + 12) % 12];
}

export function keyName(fifths: number, mode: Mode): string {
  return `${noteName(fifthsToTonicPc(fifths, mode), fifths)} ${mode}`;
}

// Krumhansl-Kessler key profiles
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function corr(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Estimate the key from note content (used when a file carries no key signature). */
export function detectKey(notes: Pick<Note, 'midi' | 'dur'>[]): { fifths: number; mode: Mode } {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[n.midi % 12] += Math.max(0.25, n.dur);
  let best = { score: -2, pc: 0, mode: 'major' as Mode };
  for (let pc = 0; pc < 12; pc++) {
    const rot = (arr: number[]) => arr.map((_, i) => arr[(i - pc + 12) % 12]);
    for (const [prof, mode] of [[KK_MAJOR, 'major'], [KK_MINOR, 'minor']] as const) {
      const s = corr(hist, rot(prof as number[]));
      if (s > best.score) best = { score: s, pc, mode };
    }
  }
  return { fifths: pcToFifths(best.pc, best.mode), mode: best.mode };
}

ANNEXE I — src/io/pdf.ts
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Piece } from '../core/types';

let loading: Promise<typeof import('pdfjs-dist')> | null = null;
const pdfjs = () => loading ??= import('pdfjs-dist');

export interface PdfTextData { pageCount: number; text: string; encrypted: boolean }
export async function readPdfText(data: Uint8Array): Promise<PdfTextData> {
  const { getDocument } = await pdfjs();
  try {
    const doc = await getDocument({ data: data.slice(), useSystemFonts: true }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const text = await (await doc.getPage(i)).getTextContent();
      pages.push(text.items.map((x) => 'str' in x ? x.str : '').join(' '));
    }
    return { pageCount: doc.numPages, text: pages.join('\n'), encrypted: false };
  } catch (e) {
    if (e instanceof Error && /password/i.test(e.name + e.message)) return { pageCount: 0, text: '', encrypted: true };
    throw e;
  }
}

/** Cross-check only: textual evidence is attached; OMR notes are never overwritten by it. */
export function crossCheckText(piece: Piece, info: PdfTextData): Piece {
  const text = info.text.replace(/\s+/g, ' ').trim();
  const title = piece.title === 'Untitled score' ? text.split(/\s{2,}|\n/)[0]?.slice(0, 120) : piece.title;
  return { ...piece, title: title || piece.title, sourcePdf: `${info.pageCount} pages; embedded text ${text.length ? 'available' : 'not available (probably scanned)'}` };
}

export async function renderPdfPage(data: Uint8Array, page: number, canvas: HTMLCanvasElement): Promise<void> {
  const { getDocument } = await pdfjs();
  const doc: PDFDocumentProxy = await getDocument({ data: data.slice() }).promise;
  const p = await doc.getPage(Math.max(1, Math.min(doc.numPages, page)));
  const viewport = p.getViewport({ scale: 1.5 });
  canvas.width = viewport.width; canvas.height = viewport.height;
  await p.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
}

ANNEXE J — src/ui/staff.ts (fichier intégral : conversion et rendu complets)
import { stemUp, stemTip, beamLine, beamBeatLength, displacedHeads } from '../core/engrave';
import type { Piece, Note } from '../core/types';
import type { NoteResult, NoteStatus } from '../core/evaluator';

// Conventional engraving glyphs come from Bravura (SMuFL), bundled under the SIL OFL.
const G = {
  gClef: 0xe050, fClef: 0xe062, sharp: 0xe262, flat: 0xe260, natural: 0xe261,
  black: 0xe0a4, half: 0xe0a3, whole: 0xe0a2, ped: 0xe650, pedUp: 0xe655,
  dynP: 0xe520, dynM: 0xe521, dynF: 0xe522, dynR: 0xe523, dynS: 0xe524, dynZ: 0xe525,
  fermA: 0xe4c0, fermB: 0xe4c1, accA: 0xe4a0, accB: 0xe4a1, stacA: 0xe4a2, stacB: 0xe4a3, stac2A: 0xe4a6, stac2B: 0xe4a7, tenA: 0xe4a4, tenB: 0xe4a5, marA: 0xe4ac, marB: 0xe4ad,
  trill: 0xe566, mord: 0xe56d, mordInv: 0xe56c, turn: 0xe567, turnInv: 0xe568,
  flag8Up: 0xe240, flag8Dn: 0xe241, flag16Up: 0xe242, flag16Dn: 0xe243, ts0: 0xe080,
} as const;
const glyph = (cp: number) => String.fromCodePoint(cp);
const DYN_GLYPH: Record<string, number> = { p: G.dynP, m: G.dynM, f: G.dynF, r: G.dynR, s: G.dynS, z: G.dynZ };
/** "mf" -> glyph string; returns null for anything that is not made of p m f r s z */
const dynString = (t: string) => (/^[pmfrsz]+$/.test(t) ? Array.from(t).map((ch) => glyph(DYN_GLYPH[ch])).join('') : null);

const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
const STEP_OF_PC_SHARP = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const STEP_OF_PC_FLAT = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6];
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3]; // B E A D G C F
// key-signature positions in half-spaces above the bottom line
const KS_SHARP_TREBLE = [8, 5, 9, 6, 3, 7, 4];
const KS_FLAT_TREBLE = [4, 7, 3, 6, 2, 5, 1];
const KS_SHARP_BASS = [6, 3, 7, 4, 1, 5, 2];
const KS_FLAT_BASS = [2, 5, 1, 4, 0, 3, -1];

export interface Glyph { x: number; y: number; w: number; note: Note }
export interface StaffOpts {
  width: number;
  /** staff-space size in px (bigger = larger score) */
  sp?: number;
  /** override of measures per row */
  measuresPerRow?: number;
  /** first row and number of rows to draw (a scrolling window over the piece) */
  rowStart?: number;
  rowCount?: number;
  /** virtual scrolling: draw only the band [viewTop, viewTop+viewH) of the full score */
  viewTop?: number;
  viewH?: number;
  highlight?: { startBeat: number; endBeat: number } | null;
  results?: Map<number, NoteStatus>;
  expectedNow?: Set<number>;
  showNames?: boolean;
  hand?: 1 | 2 | 'both';
  playhead?: number | null;
  showPedal?: boolean;
  /** children's mode: colour each note by its letter */
  colorNotes?: boolean;
  /** note-name style: letters (C D E) or solfège (Do Ré Mi) */
  solfege?: boolean;
}
export interface Layout {
  height: number;
  totalHeight: number;
  rowH: number;
  headerH: number;
  perRow: number;
  rowsTotal: number;
  rowStart: number;
  rowCount: number;
  measureRects: { index: number; x: number; y: number; w: number; h: number }[];
  glyphs: Glyph[];
}

const SOLFEGE: Record<string, string> = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
const KID_COLORS = ['#ff6b57', '#ffb020', '#2fbf71', '#20b2aa', '#4d8dff', '#8b6bff', '#ff6fa8'];
export const STATUS_COLOR: Record<NoteStatus, string> = {
  perfect: '#2fbf71', good: '#7ccf8b', early: '#f5a524', late: '#f5a524', missed: '#e5484d', wrong: '#e5484d',
};

/** Diatonic spelling of a pitch for the key (letter index, octave, accidental). */
function spell(midi: number, fifths: number): { step: number; octave: number; acc: -1 | 0 | 1 } {
  const pc = midi % 12;
  const keyAcc = new Map<number, number>();
  if (fifths > 0) for (let i = 0; i < fifths; i++) keyAcc.set(SHARP_ORDER[i % 7], 1);
  if (fifths < 0) for (let i = 0; i < -fifths; i++) keyAcc.set(FLAT_ORDER[i % 7], -1);
  const finish = (letter: number, a: number) => ({ step: letter, octave: Math.floor((midi - a - LETTER_PC[letter]) / 12) - 1, acc: a as -1 | 0 | 1 });
  for (const [letter, a] of keyAcc) if ((LETTER_PC[letter] + a + 12) % 12 === pc) return finish(letter, a);
  const natural = LETTER_PC.indexOf(pc);
  if (natural >= 0 && !keyAcc.has(natural)) return finish(natural, 0);
  const step = (fifths < 0 ? STEP_OF_PC_FLAT : STEP_OF_PC_SHARP)[pc];
  const d = (pc - LETTER_PC[step] + 12) % 12;
  return finish(step, d === 1 ? 1 : d === 11 ? -1 : 0);
}
const diatonic = (s: { step: number; octave: number }) => s.octave * 7 + s.step;
const posTreble = (d: number) => d - (4 * 7 + 2); // bottom line E4
const posBass = (d: number) => d - (2 * 7 + 4); // bottom line G2
const NAMES_SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const NAMES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

/** distinct onsets of each measure, relative to the measure start (cached per piece) */
const onsetCache = new WeakMap<Piece, number[][]>();
function onsetsOf(piece: Piece): number[][] {
  let r = onsetCache.get(piece);
  if (r) return r;
  r = piece.measures.map(() => [] as number[]);
  const seen = r.map(() => new Set<string>());
  for (const n of piece.notes) {
    const mi = Math.min(piece.measures.length - 1, Math.max(0, n.measure));
    const rel = Math.max(0, n.start - piece.measures[mi].start);
    const key = rel.toFixed(4);
    if (!seen[mi].has(key)) { seen[mi].add(key); r[mi].push(rel); }
  }
  r.forEach((a) => a.sort((x, y) => x - y));
  onsetCache.set(piece, r);
  return r;
}
/** Measures per row: as many as fit, but fewer when a bar is crowded (at least ~1.7 staff spaces per distinct onset). */
export function perRowFor(width: number, sp: number, piece?: Piece): number {
  const usable = width - 8 * sp;
  let per = Math.max(1, Math.min(6, Math.floor(usable / (15 * sp))));
  if (piece) {
    const dens = Math.max(1, ...onsetsOf(piece).map((a) => a.length));
    per = Math.max(1, Math.min(per, Math.floor(usable / (dens * 2.8 * sp + sp * 2))));
  }
  return per;
}
export const rowCountOf = (piece: Piece, width: number, sp = 9.5, per?: number) => Math.ceil(piece.measures.length / (per ?? perRowFor(width, sp, piece)));

export function renderStaff(canvas: HTMLCanvasElement, piece: Piece, o: StaffOpts): Layout {
  const dpr = window.devicePixelRatio || 1;
  const sp = o.sp ?? 9.5;
  const per = o.measuresPerRow ?? perRowFor(o.width, sp, piece);
  const rowsTotal = Math.ceil(piece.measures.length / per);
  const rowH = sp * 20;
  const headerH = sp * 3.6;
  const total = Math.ceil(headerH + rowsTotal * rowH + sp);
  const viewTop = o.viewTop ?? 0;
  const H = Math.min(total, Math.ceil(o.viewH ?? total));
  let rowStart = Math.max(0, Math.min(rowsTotal - 1, Math.floor((viewTop - headerH) / rowH)));
  let rowCount = Math.max(1, Math.min(rowsTotal - rowStart, Math.ceil((viewTop + H - headerH) / rowH) - rowStart + 1));
  if (o.rowStart != null) { rowStart = Math.max(0, Math.min(o.rowStart, rowsTotal - 1)); rowCount = Math.max(1, Math.min(o.rowCount ?? rowsTotal, rowsTotal - rowStart)); }
  canvas.width = Math.floor(o.width * dpr);
  canvas.height = Math.floor(H * dpr);
  canvas.style.width = o.width + 'px';
  canvas.style.height = H + 'px';
  const c = canvas.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, -viewTop * dpr);
  c.clearRect(0, viewTop, o.width, H);
  const css = getComputedStyle(canvas);
  const ink = css.getPropertyValue('--ink').trim() || '#1e1b2e';
  const dim = css.getPropertyValue('--dim').trim() || '#8a8798';
  const accent = css.getPropertyValue('--accent').trim() || '#6a55ff';
  const paper = css.getPropertyValue('--paper').trim() || '#f6f3ea';
  const fifths = piece.keyFifths;
  const names = fifths < 0 ? NAMES_FLAT : NAMES_SHARP;
  const layout: Layout = { height: H, totalHeight: total, rowH, headerH, perRow: per, rowsTotal, rowStart, rowCount, measureRects: [], glyphs: [] };
  const bravura = (px: number) => `${px}px Bravura`;
  const text = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    c.font = font; c.fillStyle = color; c.textAlign = align; c.fillText(s, x, y); c.textAlign = 'left';
  };

  // ---- title block
  text(piece.title, o.width / 2, sp * 1.75, `600 ${sp * 1.7}px Georgia, 'Times New Roman', serif`, ink, 'center');
  if (piece.composer) text(piece.composer, o.width - sp, sp * 3.0, `italic ${sp * 1.05}px Georgia, serif`, dim, 'right');
  text(`${piece.timeSig[0]}/${piece.timeSig[1]}  ♩ = ${piece.bpm}`, sp, sp * 3.0, `${sp * 1.0}px system-ui, sans-serif`, dim);

  // ---- layout metrics shared by all rows
  const padX = sp * 0.8;
  const clefW = sp * 3.3;
  const ksW = Math.abs(fifths) * sp * 1.15 + (fifths ? sp * 0.6 : 0);
  const tsW = sp * 2.6;
  const leftOf = (row: number) => padX + clefW + ksW + (row === 0 ? tsW : sp * 0.6);

  for (let r = rowStart; r < rowStart + rowCount; r++) {
    const top = headerH + r * rowH + sp * 3.2; // treble top line y
    const trebleBottom = top + sp * 4;
    const bassTop = trebleBottom + sp * 4.6;
    const bassBottom = bassTop + sp * 4;
    const left = leftOf(r);
    const right = o.width - padX;
    const mw = (right - left) / per;

    // staff lines + system bar
    c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 11);
    for (let l = 0; l < 5; l++) {
      c.beginPath(); c.moveTo(padX, top + l * sp); c.lineTo(right, top + l * sp); c.stroke();
      c.beginPath(); c.moveTo(padX, bassTop + l * sp); c.lineTo(right, bassTop + l * sp); c.stroke();
    }
    c.beginPath(); c.moveTo(padX, top); c.lineTo(padX, bassBottom); c.stroke();
    // brace
    c.lineWidth = sp * 0.22;
    c.beginPath(); c.moveTo(padX - sp * 0.4, top); c.lineTo(padX - sp * 0.4, bassBottom); c.stroke();
    c.lineWidth = Math.max(1, sp / 11);

    // clefs: G clef sits on the 2nd line, F clef on the 4th line
    text(glyph(G.gClef), padX + sp * 0.5, trebleBottom - sp, bravura(sp * 4), ink);
    text(glyph(G.fClef), padX + sp * 0.5, bassTop + sp, bravura(sp * 4), ink);

    // key signature
    if (fifths !== 0) {
      const sharp = fifths > 0;
      const cnt = Math.min(7, Math.abs(fifths));
      for (let i = 0; i < cnt; i++) {
        const x = padX + clefW + i * sp * 1.15;
        const pt = (sharp ? KS_SHARP_TREBLE : KS_FLAT_TREBLE)[i];
        const pb = (sharp ? KS_SHARP_BASS : KS_FLAT_BASS)[i];
        text(glyph(sharp ? G.sharp : G.flat), x, trebleBottom - pt * (sp / 2), bravura(sp * 4), ink);
        text(glyph(sharp ? G.sharp : G.flat), x, bassBottom - pb * (sp / 2), bravura(sp * 4), ink);
      }
    }
    // time signature on the first row
    if (r === 0) {
      const tx = padX + clefW + ksW + sp * 0.3;
      const digits = (n: number, base: number) => String(n).split('').forEach((d, i) => text(glyph(G.ts0 + +d), tx + i * sp * 1.7, base, bravura(sp * 4), ink));
      digits(piece.timeSig[0], top + sp * 2); digits(piece.timeSig[1], top + sp * 4);
      digits(piece.timeSig[0], bassTop + sp * 2); digits(piece.timeSig[1], bassTop + sp * 4);
    }

    const rowFirst = r * per, rowLast = Math.min(piece.measures.length - 1, rowFirst + per - 1);
    const rowStartBeat = piece.measures[rowFirst].start;
    const rowEndBeat = piece.measures[rowLast].start + piece.measures[rowLast].length;
    const xAtBeat = (beat: number) => {
      let mi = rowFirst;
      for (let k = rowFirst; k <= rowLast; k++) if (piece.measures[k].start <= beat + 1e-9) mi = k;
      const m = piece.measures[mi];
      const x0 = left + (mi - rowFirst) * mw;
      // half proportional to time, half to the order of onsets, so dense runs are not squeezed together
      const ons = onsetsOf(piece)[mi], rel = Math.min(m.length, Math.max(0, beat - m.start));
      let idx = 0; while (idx + 1 < ons.length && ons[idx + 1] <= rel + 1e-9) idx++;
      const nxt = idx + 1 < ons.length ? ons[idx + 1] : m.length;
      const rank = ons.length ? (idx + (nxt > ons[idx] ? Math.min(1, (rel - ons[idx]) / (nxt - ons[idx])) : 0)) / ons.length : 0;
      return x0 + sp * 0.8 + (0.5 * (rel / m.length) + 0.5 * rank) * (mw - sp * 1.8);
    };

    for (let k = 0; k < per; k++) {
      const mi = rowFirst + k;
      const m = piece.measures[mi];
      if (!m) break;
      const x0 = left + k * mw;
      layout.measureRects.push({ index: mi, x: x0, y: top - sp * 2.5 - viewTop, w: mw, h: bassBottom - top + sp * 5 });
      if (o.highlight && m.start < o.highlight.endBeat && m.start + m.length > o.highlight.startBeat) {
        const a = Math.max(m.start, o.highlight.startBeat), b = Math.min(m.start + m.length, o.highlight.endBeat);
        c.fillStyle = accent + '26';
        c.fillRect(x0 + ((a - m.start) / m.length) * mw, top - sp * 1.6, ((b - a) / m.length) * mw, bassBottom - top + sp * 3.2);
      }
      if (piece.suspect?.includes(mi)) { c.fillStyle = 'rgba(229,72,77,.10)'; c.fillRect(x0, top - sp * 1.6, mw, bassBottom - top + sp * 2.2); text(m.number + ' ⚠', x0 + sp * 0.2, top - sp * 0.7, `700 ${sp * 0.95}px system-ui, sans-serif`, '#e5484d'); }
      else text(m.number, x0 + sp * 0.2, top - sp * 0.7, `${sp * 0.95}px system-ui, sans-serif`, dim);
      c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 11);
      c.beginPath(); c.moveTo(x0 + mw, top); c.lineTo(x0 + mw, bassBottom); c.stroke();
      if (mi === piece.measures.length - 1) { c.lineWidth = sp * 0.3; c.beginPath(); c.moveTo(x0 + mw - sp * 0.3, top); c.lineTo(x0 + mw - sp * 0.3, bassBottom); c.stroke(); c.lineWidth = Math.max(1, sp / 11); }
    }

    // notes of this row (binary-searched by beat range)
    const engr: { n: Note; x: number; y: number; pos: number; color: string }[] = [];
    // chords with seconds: one head of each adjacent pair goes to the other side of the stem
    const dxOf = new Map<Note, number>();
    {
      const groups = new Map<string, Note[]>();
      for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
        if (o.hand && o.hand !== 'both' && n.staff !== o.hand) continue;
        const k = n.staff + ':' + n.start.toFixed(4);
        (groups.get(k) ?? groups.set(k, []).get(k)!).push(n);
      }
      groups.forEach((ns) => {
        if (ns.length < 2) return;
        const ps = ns.map((n) => { const d = diatonic(spell(n.midi, fifths)); return n.staff === 1 ? posTreble(d) : posBass(d); });
        const up = stemUp(ps);
        displacedHeads(ps, up).forEach((i) => dxOf.set(ns[i], (up ? 1 : -1) * sp * 1.12));
      });
    }
    for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
      if (o.hand && o.hand !== 'both' && n.staff !== o.hand) continue;
      const s = spell(n.midi, fifths);
      const d = diatonic(s);
      const treble = n.staff === 1;
      const pos = treble ? posTreble(d) : posBass(d);
      const base = treble ? trebleBottom : bassBottom;
      const y = base - pos * (sp / 2);
      const x0n = xAtBeat(n.start), dxn = dxOf.get(n) ?? 0, x = x0n + dxn;
      const st = o.results?.get(n.id);
      const color = st ? STATUS_COLOR[st] : o.expectedNow?.has(n.midi) ? accent : o.colorNotes ? KID_COLORS[s.step] : ink;
      const headW = sp * 1.18;
      // ledger lines
      c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 9);
      for (let ly = base + sp; ly <= y + 0.1; ly += sp) { c.beginPath(); c.moveTo(x - headW * 0.8, ly); c.lineTo(x + headW * 0.8, ly); c.stroke(); }
      for (let ly = base - 5 * sp; ly >= y - 0.1; ly -= sp) { c.beginPath(); c.moveTo(x - headW * 0.8, ly); c.lineTo(x + headW * 0.8, ly); c.stroke(); }
      // accidental (only when the key signature does not already say it)
      const kd = fifths > 0 ? SHARP_ORDER.slice(0, Math.min(7, fifths)) : fifths < 0 ? FLAT_ORDER.slice(0, Math.min(7, -fifths)) : [];
      const inKey = s.acc !== 0 && kd.includes(s.step) && (fifths > 0 ? s.acc === 1 : s.acc === -1);
      if (s.acc !== 0 && !inKey) text(glyph(s.acc === 1 ? G.sharp : G.flat), x - headW - sp * 0.75, y, bravura(sp * 4), color);
      else if (s.acc === 0 && kd.includes(s.step)) text(glyph(G.natural), x - headW - sp * 0.75, y, bravura(sp * 4), color);
      // head
      const head = n.dur >= 4 ? G.whole : n.dur >= 2 ? G.half : G.black;
      text(glyph(head), x - headW / 2, y, bravura(sp * 4), color);
      const up = pos < 4;
      engr.push({ n, x: x0n, y, pos, color });
      // augmentation dot
      if ([0.75, 1.5, 3].some((v) => Math.abs(n.dur - v) < 1e-6)) {
        c.fillStyle = color; c.beginPath(); c.arc(x + headW * 0.95, y - (pos % 2 === 0 ? sp * 0.25 : 0), sp * 0.16, 0, Math.PI * 2); c.fill();
      }
      // note name: large, with a halo, on the side opposite to the stem
      if (o.showNames) {
        let label = names[n.midi % 12];
        if (o.solfege) label = label.replace(/^[A-G]/, (l) => SOLFEGE[l]);
        const fy = up ? y + sp * 2.3 : y - sp * 1.5;
        c.font = `700 ${Math.max(13, sp * 1.15)}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.lineJoin = 'round';
        c.strokeStyle = paper; c.lineWidth = 4; c.strokeText(label, x, fy);
        c.fillStyle = color; c.fillText(label, x, fy);
        c.textAlign = 'left';
      }
      layout.glyphs.push({ x, y, w: headW, note: n });
    }

    // sustain pedal marks under the bass staff
    if (o.showPedal !== false && piece.pedals?.length) {
      const py = bassBottom + sp * 4.0;
      for (const p of piece.pedals) {
        if (p.end <= rowStartBeat || p.start >= rowEndBeat) continue;
        const startsHere = p.start >= rowStartBeat - 1e-9;
        const endsHere = p.end <= rowEndBeat + 1e-9;
        const x1 = startsHere ? xAtBeat(p.start) : left;
        const x2 = endsHere ? xAtBeat(p.end) : right - sp * 0.5;
        c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 10);
        c.beginPath(); c.moveTo(x1 + (startsHere ? sp * 2.6 : 0), py); c.lineTo(x2, py);
        if (endsHere) c.lineTo(x2, py - sp * 0.7);
        c.stroke();
        if (startsHere) text(glyph(G.ped), x1, py + sp * 0.5, bravura(sp * 2.2), ink);
        else text('(Ped.)', x1, py - sp * 0.3, `italic ${sp * 0.95}px Georgia, serif`, dim);
        if (endsHere && !(piece.pedals ?? []).some((q) => Math.abs(q.start - p.end) < 1e-6) && x2 - x1 > sp * 4.5) text(glyph(G.pedUp), x2 - sp * 0.4, py + sp * 1.4, bravura(sp * 2), ink);
      }
    }

    // stems, flags and beams: notes are grouped into chords (shared stem) and eighth/sixteenth runs are joined by beams
    {
      const headW = sp * 1.18;
      const beatLen = beamBeatLength(piece.timeSig[0], piece.timeSig[1]);
      const lanes = new Map<string, typeof engr>();
      for (const e of engr) { const k = e.n.staff + ':' + ((e.n as { voice?: number }).voice ?? 1); (lanes.get(k) ?? lanes.set(k, []).get(k)!).push(e); }
      const voicesOf = (staff: number) => new Set(Array.from(lanes.keys()).filter((k) => k.startsWith(staff + ':')).map((k) => k.split(':')[1])).size;
      lanes.forEach((arr, key) => {
        const [stf, vc] = key.split(':').map(Number);
        const multi = voicesOf(stf) > 1;
        // chords = same start in the lane
        const chords: { items: typeof engr; start: number; dur: number; up: boolean; x: number; top: number; bot: number }[] = [];
        arr.sort((p1, p2) => p1.n.start - p2.n.start);
        for (const e of arr) {
          const last = chords[chords.length - 1];
          if (last && Math.abs(last.start - e.n.start) < 1e-6) last.items.push(e);
          else chords.push({ items: [e], start: e.n.start, dur: e.n.dur, up: true, x: e.x, top: 0, bot: 0 });
        }
        for (const ch of chords) {
          const ys = ch.items.map((e) => e.y);
          ch.top = Math.min(...ys); ch.bot = Math.max(...ys);
          ch.up = multi ? vc === 1 : stemUp(ch.items.map((e) => e.pos));
          ch.dur = Math.min(...ch.items.map((e) => e.n.dur));
        }
        const stemX = (ch: (typeof chords)[number]) => (ch.up ? ch.x + headW / 2 - sp * 0.06 : ch.x - headW / 2 + sp * 0.06);
        const colorOf = (ch: (typeof chords)[number]) => ch.items[0].color;
        const beamable = (ch: (typeof chords)[number]) => ch.dur <= 0.5 + 1e-6;
        const done = new Set<(typeof chords)[number]>();
        for (let i = 0; i < chords.length; i++) {
          const first = chords[i];
          if (done.has(first)) continue;
          // collect a beam group: consecutive, touching, same beat group
          const grp = [first];
          if (beamable(first)) {
            while (i + grp.length < chords.length) {
              const prev = grp[grp.length - 1], nx = chords[i + grp.length];
              if (!beamable(nx) || Math.abs(nx.start - (prev.start + prev.dur)) > 1e-6) break;
              if (Math.floor((nx.start + 1e-6) / beatLen) !== Math.floor((first.start + 1e-6) / beatLen)) break;
              grp.push(nx);
            }
          }
          grp.forEach((g) => done.add(g));
          if (grp.length === 1) {
            const ch = first, sx = stemX(ch);
            const midY = (stf === 1 ? trebleBottom : bassBottom) - 2 * sp;
            const from = ch.up ? ch.bot : ch.top, tip = stemTip(ch.up ? ch.top : ch.bot, ch.up, sp, midY);
            if (ch.dur < 4) {
              c.strokeStyle = colorOf(ch); c.lineWidth = Math.max(1, sp / 8);
              c.beginPath(); c.moveTo(sx, from); c.lineTo(sx, tip); c.stroke();
              const flags = ch.dur <= 0.25 + 1e-6 ? 2 : ch.dur <= 0.5 + 1e-6 ? 1 : 0;
              if (flags === 1) text(glyph(ch.up ? G.flag8Up : G.flag8Dn), sx - sp * 0.06, tip, bravura(sp * 4), colorOf(ch));
              if (flags === 2) text(glyph(ch.up ? G.flag16Up : G.flag16Dn), sx - sp * 0.06, tip, bravura(sp * 4), colorOf(ch));
            }
            continue;
          }
          // beamed group: one direction for all stems (majority), beam slanted between the outer stems
          const allPos = grp.flatMap((g) => g.items.map((e) => e.pos));
          const up = multi ? vc === 1 : stemUp(allPos);
          const dir = up ? -1 : 1;
          const xs = grp.map((g) => (up ? g.x + headW / 2 - sp * 0.06 : g.x - headW / 2 + sp * 0.06));
          const ext = grp.map((g) => (up ? g.top : g.bot));
          const midY = (stf === 1 ? trebleBottom : bassBottom) - 2 * sp;
          const bl = beamLine(xs, ext, up, sp, midY);
          const slope = bl.slope, b0 = bl.b0;
          const lineY = (x: number) => b0 + slope * (x - xs[0]);
          const bw = sp * 0.5, col = colorOf(grp[0]);
          c.strokeStyle = col; c.lineWidth = Math.max(1, sp / 8);
          grp.forEach((g, k) => {
            const from = up ? g.bot : g.top;
            c.beginPath(); c.moveTo(xs[k], from); c.lineTo(xs[k], lineY(xs[k])); c.stroke();
          });
          const bar = (xa: number, xb: number, off: number) => {
            c.fillStyle = col; c.beginPath();
            const ya = lineY(xa) - dir * off, yb = lineY(xb) - dir * off;
            c.moveTo(xa, ya); c.lineTo(xb, yb); c.lineTo(xb, yb - dir * -bw); c.lineTo(xa, ya - dir * -bw); c.closePath(); c.fill();
          };
          bar(xs[0] - sp * 0.04, xs[xs.length - 1] + sp * 0.04, 0);
          // second beam for sixteenths: between neighbouring sixteenths, a short stub for a lone one
          const six = grp.map((g) => g.dur <= 0.25 + 1e-6);
          for (let k = 0; k < grp.length; k++) {
            if (!six[k]) continue;
            if (k + 1 < grp.length && six[k + 1]) bar(xs[k], xs[k + 1], bw * 1.6);
            else if (!(k > 0 && six[k - 1])) { const dx = k + 1 < grp.length ? sp * 1.1 : -sp * 1.1; bar(Math.min(xs[k], xs[k] + dx), Math.max(xs[k], xs[k] + dx), bw * 1.6); }
          }
        }
      });
    }

    // printed directions: dynamics and hairpins between the staves, words above the treble staff
    for (const mk of piece.marks ?? []) {
      if (mk.kind === 'wedge') {
        const e = mk.end ?? mk.beat;
        if (e <= rowStartBeat || mk.beat >= rowEndBeat) continue;
        const x1 = mk.beat >= rowStartBeat - 1e-9 ? xAtBeat(mk.beat) : left;
        const x2 = e <= rowEndBeat + 1e-9 ? xAtBeat(e) : right - sp * 0.5;
        const ym = trebleBottom + sp * 2.3, hh = sp * 0.55;
        c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 10);
        c.beginPath();
        if (mk.cres) { c.moveTo(x2, ym - hh); c.lineTo(x1, ym); c.lineTo(x2, ym + hh); }
        else { c.moveTo(x1, ym - hh); c.lineTo(x2, ym); c.lineTo(x1, ym + hh); }
        c.stroke();
        continue;
      }
      if (mk.beat < rowStartBeat - 1e-9 || mk.beat >= rowEndBeat - 1e-9) continue;
      const x = xAtBeat(mk.beat);
      if (mk.kind === 'dyn') {
        const ds = dynString(mk.text ?? '');
        if (ds) text(ds, x, trebleBottom + sp * 3.2, bravura(sp * 2.2), ink);
        else text(mk.text ?? '', x, trebleBottom + sp * 3.0, `italic 600 ${sp * 1.1}px Georgia, serif`, ink);
      } else {
        text(mk.text ?? '', x, top - sp * 1.9, `italic ${sp * 1.05}px Georgia, serif`, ink);
      }
    }
    // articulations and ornaments: above the treble staff, below the bass staff (one set per chord)
    {
      const seen = new Set<string>();
      for (const n of notesBetween(piece, rowStartBeat, rowEndBeat)) {
        if (!n.art?.length && !n.trill && !n.mord && !n.turn) continue;
        const key = n.staff + ':' + n.start.toFixed(3);
        if (seen.has(key)) continue;
        seen.add(key);
        const x = xAtBeat(n.start) + sp * 0.6;
        const up = n.staff === 1;
        const base = up ? top - sp * 0.6 : bassBottom + sp * 2.2;
        const g1 = (a: number, b: number) => glyph(up ? a : b);
        let y = base;
        const put = (cp: number) => { text(glyph(cp), x, y, bravura(sp * 2), ink, 'center'); y += up ? -sp * 1.1 : sp * 1.1; };
        for (const a of n.art ?? []) {
          if (a === 'accent') put(up ? G.accA : G.accB);
          else if (a === 'stac') put(up ? G.stacA : G.stacB);
          else if (a === 'stacc2') put(up ? G.stac2A : G.stac2B);
          else if (a === 'tenuto') put(up ? G.tenA : G.tenB);
          else if (a === 'marcato') put(up ? G.marA : G.marB);
          else if (a === 'fermata') put(up ? G.fermA : G.fermB);
        }
        void g1;
        if (n.trill) {
          put(G.trill);
          if (n.dur >= 2) {
            const x2 = Math.min(right - sp * 0.4, xAtBeat(n.start + n.dur));
            c.strokeStyle = ink; c.lineWidth = Math.max(1, sp / 12);
            c.beginPath();
            const wy = y + (up ? sp * 1.9 : -sp * 1.9);
            c.moveTo(x + sp * 0.9, wy);
            for (let wx = x + sp * 0.9, k = 0; wx < x2; wx += sp * 0.35, k++) c.lineTo(wx + sp * 0.35, wy + (k % 2 ? sp * 0.18 : -sp * 0.18));
            c.stroke();
          }
        }
        if (n.mord) put(n.mord === 1 ? G.mordInv : G.mord);
        if (n.turn) put(n.inv ? G.turnInv : G.turn);
      }
    }

    // playhead
    if (o.playhead != null && o.playhead >= rowStartBeat && o.playhead < rowEndBeat) {
      const px = xAtBeat(o.playhead);
      c.strokeStyle = accent; c.lineWidth = 2;
      c.beginPath(); c.moveTo(px, top - sp * 1.2); c.lineTo(px, bassBottom + sp * 1.2); c.stroke();
    }
  }
  return layout;
}

/** Notes whose start lies in [a, b), using binary search (notes are sorted by start). */
function notesBetween(piece: Piece, a: number, b: number): Note[] {
  const ns = piece.notes;
  let lo = 0, hi = ns.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (ns[mid].start < a - 1e-9) lo = mid + 1; else hi = mid; }
  const out: Note[] = [];
  for (let i = lo; i < ns.length && ns[i].start < b - 1e-9; i++) out.push(ns[i]);
  return out;
}

export function resultsMap(results: NoteResult[]): Map<number, NoteStatus> {
  const m = new Map<number, NoteStatus>();
  for (const r of results) m.set(r.note.id, r.status);
  return m;
}

ANNEXE K — src/core/engrave.ts
/**
 * Engraving rules (Gould "Behind Bars", Ross "The Art of Music Engraving") as pure functions.
 * Positions are staff half-spaces counted up from the bottom line (0 = bottom line, 4 = middle line, 8 = top line);
 * y values are canvas pixels (grow downwards) and `sp` is one staff space.
 */

/** Stem direction for a chord or beamed group: the note furthest from the middle line decides; a tie goes stems-down. */
export function stemUp(positions: number[]): boolean {
  let far = 0;
  for (const p of positions) if (Math.abs(p - 4) > Math.abs(far) || (Math.abs(p - 4) === Math.abs(far) && p > 4)) far = p - 4;
  return far < 0;
}

/** Stem tip for a single stem: 3.5 spaces, but long enough to reach the middle line when the note is far outside the staff. */
export function stemTip(noteY: number, up: boolean, sp: number, midY: number): number {
  return up ? Math.min(noteY - sp * 3.5, midY) : Math.max(noteY + sp * 3.5, midY);
}

/**
 * Beam line through a group. `xs` are stem x positions, `ext` the y of the notehead nearest the beam for each stem.
 * Returns the beam y at xs[0] and the slope (dy/dx).
 *  - the slope follows the contour of the end notes but is flat when an inner note is more extreme than the ends,
 *  - it is limited (about 1.25 spaces of rise over the group, less for short groups) and snapped to quarter spaces,
 *  - every stem is at least 3 spaces long (3.5 where the beam is level) and the beam reaches the middle line.
 */
export function beamLine(xs: number[], ext: number[], up: boolean, sp: number, midY: number): { b0: number; slope: number } {
  const n = xs.length, dir = up ? -1 : 1;
  const width = Math.max(1, xs[n - 1] - xs[0]);
  const first = ext[0], last = ext[n - 1];
  let rise = last - first;
  // inner note beyond the line joining the outer ones (toward the beam) -> level beam
  for (let k = 1; k < n - 1; k++) {
    const lineAt = first + (rise * (xs[k] - xs[0])) / width;
    if (dir * (ext[k] - lineAt) > 0.01) { rise = 0; break; }
  }
  const cap = Math.min(sp * 1.25, sp * 0.4 * (n - 1) + sp * 0.25);
  rise = Math.max(-cap, Math.min(cap, rise));
  // small rises (under half a space) look like mistakes: flatten them
  if (Math.abs(rise) < sp * 0.5) rise = 0;
  rise = Math.round(rise / (sp * 0.25)) * sp * 0.25;
  const slope = rise / width;
  // start 3.5 spaces beyond the extreme notehead, then push out until every stem is long enough
  let b0 = (up ? Math.min(...ext) : Math.max(...ext)) + dir * sp * 3.5 - slope * 0; // refined below
  const at = (k: number, base: number) => base + slope * (xs[k] - xs[0]);
  // anchor so that the stem of the most extreme note is exactly 3.5 spaces
  let need = -Infinity;
  for (let k = 0; k < n; k++) {
    const target = ext[k] + dir * sp * (rise === 0 ? 3.5 : 3.0);
    const base = target - slope * (xs[k] - xs[0]);
    need = up ? Math.max(need === -Infinity ? -Infinity : need, -Infinity) : need;
    b0 = k === 0 ? base : up ? Math.min(b0, base) : Math.max(b0, base);
  }
  // the beam must reach the middle line (stems of notes far from the staff)
  const mid = up ? Math.min(at(0, b0), at(n - 1, b0)) : Math.max(at(0, b0), at(n - 1, b0));
  if (up ? mid > midY : mid < midY) b0 += midY - mid;
  void need;
  return { b0, slope };
}

/** Beats where a group may break: 4/4 beams by the beat, compound metres (x/8, x divisible by 3) by the dotted quarter. */
export function beamBeatLength(num: number, den: number): number {
  return den === 8 && num % 3 === 0 ? 1.5 : 1;
}

/**
 * Notes of one chord that sit a second apart cannot share a side of the stem: the upper note of a stem-up chord
 * (the lower note of a stem-down chord) of each adjacent pair is moved to the other side. Returns the set of displaced indexes.
 */
export function displacedHeads(positions: number[], up: boolean): Set<number> {
  const order = positions.map((p, i) => ({ p, i })).sort((a, b) => (up ? a.p - b.p : b.p - a.p));
  const out = new Set<number>();
  for (let k = 1; k < order.length; k++) {
    const prev = order[k - 1], cur = order[k];
    if (Math.abs(cur.p - prev.p) === 1 && !out.has(prev.i)) out.add(cur.i);
  }
  return out;
}

ANNEXE L — src/core/export.ts
import type { Note, Piece } from './types';

const STEP = ['C', 'C', 'D', 'E', 'E', 'F', 'F', 'G', 'A', 'A', 'B', 'B'];
const ALTER = [0, 1, 0, -1, 0, 0, 1, 0, -1, 0, -1, 0];
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
export function exportMusicXml(p: Piece): string {
  const divisions = 12;
  const bars = p.measures.map((m) => {
    const ns = p.notes.filter((n) => n.measure === m.index).sort((a, b) => a.start - b.start || a.voice - b.voice || a.midi - b.midi);
    const voices = [...new Set(ns.map((n) => n.voice))];
    let body = `<attributes><divisions>${divisions}</divisions><key><fifths>${p.keyFifths}</fifths><mode>${p.mode}</mode></key><time><beats>${m.timeSig[0]}</beats><beat-type>${m.timeSig[1]}</beat-type></time></attributes>`;
    for (let vi = 0; vi < voices.length; vi++) {
      const v = voices[vi];
      if (vi) body += `<backup><duration>${Math.round(m.length * divisions)}</duration></backup>`;
      let cursor = 0;
      const vn = ns.filter((n) => n.voice === v), grouped = new Map<number, Note[]>();
      for (const n of vn) { const k = Math.round(n.start * 1000); grouped.set(k, [...(grouped.get(k) ?? []), n]); }
      for (const group of grouped.values()) {
        const start = group[0].start - m.start;
        if (start > cursor) body += `<forward><duration>${Math.round((start - cursor) * divisions)}</duration></forward>`;
        group.forEach((n, i) => {
          const step = n.spelling?.step ?? STEP[n.midi % 12], alter = n.spelling?.alter ?? ALTER[n.midi % 12];
          body += `<note>${i ? '<chord/>' : ''}<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${n.spelling?.octave ?? Math.floor(n.midi / 12) - 1}</octave></pitch><duration>${Math.round(n.dur * divisions)}</duration><voice>${v}</voice><staff>${n.staff}</staff>${n.art?.map((a) => `<notations><articulations><${a === 'stac' ? 'staccato' : a}/></articulations></notations>`).join('') ?? ''}</note>`;
        });
        cursor = start + group[0].dur;
      }
      if (cursor < m.length) body += `<forward><duration>${Math.round((m.length - cursor) * divisions)}</duration></forward>`;
    }
    return `<measure number="${esc(m.number)}">${body}</measure>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd"><score-partwise version="4.0"><work><work-title>${esc(p.title)}</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('')}</part></score-part>`;
}

export function exportMidi(p: Piece): Uint8Array {
  const ppq = 480, raw: number[] = [], text = (s: string) => Array.from(new TextEncoder().encode(s));
  const vlq = (x: number) => { const a = [x & 127]; while (x >>= 7) a.unshift((x & 127) | 128); return a; };
  raw.push(0, 255, 81, 3, ...vlq(Math.round(60000000 / p.bpm)).slice(-3).map((x) => x & 127));
  const events: { tick: number; data: number[]; order: number }[] = [];
  for (const n of p.notes) {
    events.push({ tick: Math.round(n.start * ppq), data: [144, n.midi, Math.round((n.vel ?? .7) * 127)], order: 1 });
    events.push({ tick: Math.round((n.start + n.dur * (n.len ?? 1)) * ppq), data: [128, n.midi, 0], order: 0 });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  let last = 0;
  for (const e of events) { raw.push(...vlq(e.tick - last), ...e.data); last = e.tick; }
  raw.push(0, 255, 47, 0);
  const u32 = (n: number) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255];
  return new Uint8Array([...text('MThd'), ...u32(6), 0, 0, 0, 1, ppq >> 8, ppq & 255, ...text('MTrk'), ...u32(raw.length), ...raw]);
}

export function downloadScore(p: Piece, format: 'json' | 'musicxml' | 'mid'): void {
  const data = format === 'json' ? new TextEncoder().encode(JSON.stringify(p, null, 2)) : format === 'musicxml' ? new TextEncoder().encode(exportMusicXml(p)) : exportMidi(p);
  const blob = new Blob([data as BlobPart], { type: format === 'mid' ? 'audio/midi' : 'application/' + format });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = p.title.replace(/[^\w-]+/g, '_') + '.' + format; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

ANNEXE M — electron/preload.cjs
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('noteoDesktop', {
  platform: process.platform,
  omr: (bytes) => ipcRenderer.invoke('noteo:omr', bytes),
  onOmrProgress: (callback) => { const fn = (_e, data) => callback(data); ipcRenderer.on('noteo:omr-progress', fn); return () => ipcRenderer.removeListener('noteo:omr-progress', fn); },
});
