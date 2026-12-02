# Noteo — fiche technique pour le module d’import

Périmètre : code local dans `C:\Users\ghbmu\noteo-omr-work`. Cette fiche décrit l’implémentation inspectée, pas une validation du site déployé. Aucun nouveau test fonctionnel ou déploiement n’a été effectué pour cette fiche.

## 1. Stack

Interface TypeScript, HTML et CSS avec Vite, manipulation directe du DOM ; rendu de partition Canvas 2D et mains 3D avec Three.js. Application desktop Electron avec processus principal CommonJS et IPC. Aucun serveur applicatif distant identifié dans le chemin d’import inspecté. Packaging configuré pour Windows x64 ; autres plateformes non validées.

Sources : `package.json`, `vite.config.ts`, `src/ui/app.ts`, `electron/main.cjs`.

## 2. Partitions et imports

- MIDI : `@tonejs/midi` 2.0.28, puis reconstruction et quantification maison dans `src/core/midi-import.ts` et `src/core/quantize.ts`.
- MusicXML : parseur maison avec DOMParser dans `src/core/musicxml-import.ts`. Format `score-partwise` accepté ; `score-timewise` refusé. Archives MXL décompressées avec fflate.
- PDF desktop : appel IPC à Audiveris local, puis import de son export MusicXML/MXL. PDF web sans pont Electron : affichage dans une iframe, sans extraction de notes. Voir `src/ui/app.ts:253–303`, `electron/main.cjs` et `electron/preload.cjs`.
- Affichage musical : moteur Canvas maison, `renderStaff()` dans `src/ui/staff.ts:123`, glyphes Bravura/SMuFL. OpenSheetMusicDisplay et Verovio sont installés ; aucun appel à ces moteurs n’a été identifié dans les sources inspectées.

Le modèle TypeScript `Piece` contient notamment des `Note` et des `Measure`. Les hauteurs sont des numéros MIDI ; débuts et durées sont exprimés en temps de noire. Le modèle comporte également des champs optionnels de notation et de validation : leur présence ne garantit pas une prise en charge complète à chaque étape. Source : `src/core/types.ts`.

Les imports sont sérialisés en JSON dans localStorage, pas automatiquement dans des fichiers JSON. Le champ `musicXml` est supprimé lors de l’ajout à la bibliothèque. Sources : `src/ui/app.ts:26–28`, `src/ui/app.ts:290–303`.

### Vérification complémentaire de PDF.js

`src/io/pdf.ts:8–23` extrait le texte intégré avec PDF.js et traite les erreurs de mot de passe. Ce n’est pas un moteur OMR. `crossCheckText()` joint un résumé du nombre de pages et de la disponibilité du texte au modèle ; il peut proposer un titre, mais ne modifie pas les notes (`src/io/pdf.ts:26–30`). `renderPdfPage()` rasterise une page dans un Canvas à l’échelle 1,5 (`src/io/pdf.ts:33–40`).

Le chemin d’import utilisateur inspecté ne fait appel à aucune de ces trois fonctions : il passe directement par Audiveris ou par l’iframe. L’existence de ces utilitaires ne prouve donc pas un recoupement PDF/OMR actif. Leur utilisation éventuelle ailleurs dans le projet n’a pas été établie par une recherche globale réussie.

## 3. Instruments

Le modèle et l’enseignement sont orientés piano à deux portées : portée 1/main droite et portée 2/main gauche. Le validateur utilise la tessiture MIDI 21–108. Les timbres piano, Rhodes et guitare ne constituent pas une prise en charge spécialisée de la notation de ces instruments. Aucun support dédié de tablature, de chant ou d’ensemble multi-instruments n’a été identifié.

Sources : `src/core/types.ts`, `src/core/store.ts`, `src/core/score-data.ts:34`, `HANDOFF.md`.

## 4. Suivi du jeu

Entrées : Web MIDI, microphone via getUserMedia/Web Audio, clavier d’ordinateur et piano à l’écran. La compatibilité USB ou Bluetooth dépend de l’exposition du périphérique à Web MIDI ; elle n’a pas été testée ici.

Le chemin microphone inspecté utilise une détection maison décrite comme YIN, un AnalyserNode avec fenêtre de 4096 échantillons et requestAnimationFrame. Ce chemin n’est pas un AudioWorklet. Du code de détection d’accords existe, sans validation acoustique dans cette inspection.

Les événements joués contiennent une hauteur MIDI et un horodatage en millisecondes sur l’horloge performance.now(). Le moteur calcule l’instant attendu à partir du début en temps de noire et d’un BPM constant, puis apparie hauteur et proximité temporelle. Il classe les notes parfaites, bonnes, précoces, tardives, manquées ou fausses. Il n’évalue pas les durées réellement tenues, les relâchements ou la pédale. Le mode débutant attend les notes sans noter leur timing.

Sources : `src/io/inputs.ts`, `src/core/evaluator.ts:75–79`, `src/core/types.ts`, `src/ui/session.ts`.

## 5. Contraintes et licences

Le chemin inspecté traite MIDI et MusicXML dans l’interface locale, et le PDF avec un processus Audiveris local en desktop. Aucun téléversement de partition vers un service distant n’a été identifié dans ce chemin.

| Composant | Licence relevée |
|---|---|
| @tonejs/midi 2.0.28 | MIT |
| midi-file 1.2.4 | MIT |
| OpenSheetMusicDisplay 3.0.0 | BSD-3-Clause |
| Verovio 6.4.1 | LGPL-3.0-only |
| pdfjs-dist 6.5.438 | Apache-2.0 |
| fflate 0.8.3 | MIT |
| Bravura | OFL-1.1 |
| Audiveris, licence officielle consultée | GNU AGPL v3 |

Sources : métadonnées locales des paquets ; texte officiel Audiveris obtenu avec HTTP 200 : https://raw.githubusercontent.com/Audiveris/audiveris/master/LICENSE . Le texte du dépôt courant ne certifie pas à lui seul la licence exacte du binaire installé. Aucun audit exhaustif des dépendances transitives ni avis juridique n’a été réalisé.

HANDOFF.md indique Salamander CC BY 3.0, jRhodes3d CC BY 4.0 et Shinyguitar CC0 ; il signale une ambiguïté historique sur jRhodes3d. Les banques audio n’ont pas été réauditées.

## 6. Problèmes connus et limites

### PDF

Le journal existant de Moonlight rapporte un échec de l’étape STEMS sur la feuille 19, puis le refus d’exporter le livre : « Could not export since transcription did not complete successfully ». Les 22 pages ont été parcourues ; cela ne signifie pas que leur transcription a réussi. L’épuisement mémoire n’est pas établi. Aucun score de précision OMR exploitable ne peut être déduit de cet essai sans export MusicXML.

Le journal indique aussi l’absence de support OCR anglais et des avertissements de rythme et d’indications d’octave. Le gestionnaire Electron inspecté récupère le premier XML/MXL trouvé, sans fusion des mouvements ni récupération par page. Aucun délai d’expiration n’y a été identifié. L’annulation existe côté processus principal mais n’est pas exposée dans le preload lu.

Sources : `electron/main.cjs`, `electron/preload.cjs`, `OMR-RESULTS.md`, `tools/omr-benchmark/logs/moonlight.stdout.log:1158–1174`.

### MIDI et notation

La quantification et la séparation des mains sont heuristiques. L’import conserve le premier tempo et la première armure ; il ne transfère pas la vélocité des notes au modèle et récupère la pédale sur la première piste qui en contient. Il ne reconstruit pas les voix d’une même main ; les percussions sont exclues. Source : `src/core/midi-import.ts`.

Une erreur de quota localStorage est ignorée silencieusement : une sauvegarde peut ne pas persister. La conservation complète de la notation éditoriale, des reprises complexes et des parcours D.C./D.S./coda n’a pas été validée. Sources : `src/ui/app.ts:26–28`, modèle et importeurs cités ci-dessus.

## État de vérification

La fiche est fondée sur la lecture du code, des métadonnées de dépendances et d’un journal existant. Les utilitaires PDF.js ont été lus intégralement et le chemin d’import utilisateur a été relu. Aucun changement de code applicatif, aucun nouvel essai fonctionnel et aucune vérification de production ne font partie de cette livraison documentaire.
