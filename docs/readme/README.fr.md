# Ketharune

[English](../../README.md) | [Русский](../../README.ru.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md) | [Português](README.pt.md) | [Italiano](README.it.md) | [العربية](README.ar.md) | [हिन्दी](README.hi.md) | [Bahasa Indonesia](README.id.md) | [Türkçe](README.tr.md) | [Tiếng Việt](README.vi.md) | [日本語](README.ja.md) | [中文](README.zh.md) | [한국어](README.ko.md) | [Հայերեն](README.hy.md) | [Қазақша](README.kk.md) | [Українська](README.uk.md) | [Беларуская](README.be.md) | [Oʻzbekcha](README.uz.md) | [Azərbaycanca](README.az.md) | [Кыргызча](README.ky.md) | [Тоҷикӣ](README.tg.md) | [Türkmençe](README.tk.md) | [Română](README.ro.md) | [ქართული](README.ka.md)

![Ketharune](../../public/Ketharune%20icon.png)

Ketharune est un espace de travail local et mobile pour les écrivains, les scénaristes, les chercheurs et les bâtisseurs du monde.

Tous les projets, paramètres et fichiers audio restent strictement sur votre ordinateur ou téléphone. Pas de cloud, pas d'abonnement et pas de télémétrie.

Version : **v0.3.0** | Licence : **GPL-3.0** | Auteur : **Vestevi**

## Nouveautés de la v0.3.0

- **Réseaux de relations entre cartes et Studio « Schéma des liens » (`1:N`, `1:1`, `N:1`, `N:M`)** — reliez vos cartes sur le Tableau avec gestion complète des cardinalités et unification automatique des réseaux transitifs, tracés orthogonaux discrets au survol, ports magnétiques et 4e vue dédiée avec zoom vectoriel et mise en page automatique.
- **Diagramme ER SQLite interactif et clés étrangères visuelles** — agencez vos tables sur une toile ER zoomable (`Ctrl+Molette`, Ajuster, positions mémorisées par base) et tirez un lien depuis une colonne pour créer de vraies contraintes `FOREIGN KEY` (`1:N` et `1:1`, `ON DELETE` / `ON UPDATE`).
- **Étiquettes personnalisées illimitées** — créez vos propres étiquettes colorées et utilisez-les partout : Inspecteur, Classeur (y compris en lot), Tableau, Plan, Base de données et Graphe 2D/3D.
- **Texte vectoriel ultra-net et Toile infinie à 120 FPS (`.canvas`)** — suppression du flou GPU sur les cartes et toiles ; déplacement fluide 120 FPS avec repères magnétiques d’alignement, double-clic sur le fond pour créer une note, renommage personnalisé (`F2`) des cartes/fichiers/liens, zoom sur la sélection (`Shift+2`), minicarte interactive, Annuler/Rétablir complet et contraste clair/sombre soigné.
- **Moteur Rust + AVX2/SSE4.2, intégrité d’export et renforcement Android** — suppression de copies 64 Mo superflues en composition/flou 4K, parité exacte AVX2 sur pixels transparents + `vzeroupper`, exclusion du JSON brut (artboards/canvas/binaires) des exports manuscrits (DOCX/PDF/EPUB/RTF/ODT/HTML/FDX), protection anti zip-bomb, config réseau loopback Android et tutoriel étendu à **45 étapes**.

## Qu'y a-t-il à l'intérieur

- **Éditeur** — onglets de document, vue fractionnée (`Edit / Split / Read`), commandes slash (`/`), liens wiki (`[[...]]`), intégration de documents (`![[...]]`), légendes, bascules, tableaux, notes de bas de page, cases à cocher, typographie intelligente, conversion de casse, mode révision, plan de titre, fractionnement au niveau du curseur, notes quotidiennes, mode machine à écrire, mode focus et impression.
- **Vérification orthographique et grammaire** — moteur de grammaire et d'orthographe hors ligne avec suggestions multi-variantes, détection de mauvaise mise en page, paronymes, profils de relecture, restauration facultative du russe `ё`, dictionnaire personnel et liste blanche des termes du projet.
- **Corkboard** : glissez-déposez des cartes de scène avec des couleurs, des statuts, des balises, des filtres et des synopsis.
- **Contour** : arborescence des manuscrits, collections intelligentes, types d'objets et propriétés personnalisées.
- **Chronologie** — chronologie des événements et arcs d'histoire avec modèles (Structure en trois actes, Hero's Journey, Kishōtenketsu).
- **Recherche** : base de données de caractères, de lieux, d'éléments, de sources et de notes avec formatage de citation (GOST, APA, MLA, Chicago, BibTeX).
- **Carte mentale** : cartes d'idées associatives avec couleurs, historique d'annulation/rétablissement et exportation.
- **Fichiers universels et extensions visibles** — **créez des fichiers de n'importe quel format et extension** (20 catégories de format, plus de 320 extensions intégrées plus des extensions personnalisées arbitraires) avec détection automatique bidirectionnelle (la sélection d'un format sélectionne automatiquement son extension optimale pour la qualité et la compatibilité universelle ; la sélection/la saisie de n'importe quelle extension détecte automatiquement son format) et de véritables démarreurs binaires valides aux spécifications (`.docx`, `.xlsx`, `.pptx`, `.odt`, `.epub`, `.pdf`, `.png`, `.jpg`, `.webp`, `.gif`, `.bmp`, `.ico`, `.wav`, `.mp3`, `.mp4`, `.zip`, `.sqlite`). **Lisez n'importe quel fichier directement dans Ketharune** : images/SVG (zoom et rotation), audio/vidéo (contrôle de vitesse), PDF, Office & E-Books (`.docx`/`.odt`/`.pptx`/`.epub`/`.fb2`/`.rtf`), feuilles de calcul (`.xlsx`/`.ods`), bases de données SQLite, archives (`.zip`/`.jar`/`.apk`/`.cbz`), polices (aperçu du spécimen en direct), code/JSON/CSV/HTML, plus texte UTF-8/signature d'octet magique/vidage Hex et ASCII/chaînes imprimables pour les binaires arbitraires inconnus. Les extensions visibles apparaissent proprement dans le classeur, les onglets, l'éditeur, le Corkboard, le Plan et l'Inspecteur, avec l'importation par glisser-déposer du système d'exploitation.
- **Graphique de connaissances 2D/3D** — graphique à grande vitesse pour des milliers de nœuds (grille de hachage spatiale), bascule **Mode Coffre vs Mode Ketharune complet** (préservation de la sémantique et des coordonnées des liens Markdown-vault importés), outil Main/Pan (`H`, `Space`, `Alt+Drag` ou faites glisser vers la droite) pour ne jamais faire glisser accidentellement les nœuds, mises en page 2D sans chevauchement avec des rôles hiérarchiques de dépendance structurelle (`Root / Hub / Bridge / Branch / Leaf / Isolated`) et arrière-plans en anneaux/niveaux/clusters, système multi-planètes dédié (planètes et anneaux illimités, préréglages, noyaux de planètes de dossiers/documents, affectation de zones par nœud), dispositions groupées, forcées, radiales et hiérarchiques, sélection de zone de sélection (`Shift + Drag`), déplacement de groupe avec annuler/rétablir, flèches directionnelles, préréglages de caméra 3D, bascule d'inversion 3D par glisser-déplacer de la souris, PageRank, centralité métriques, chemin le plus court et exportation SVG/PNG/JSON.
- **Base de données et SQL** — SQLite 3 intégré, concepteur de schéma visuel, console de requêtes SQL, quatre vues (`Table`, `Kanban`, `Cards`, `Summary`), filtres, tri et exportation CSV.
- **Analyses** : scores de lisibilité, complexité du texte, taux de dialogue, répétitions, rythme, statistiques de session d'écriture et séquences.
- **Tutoriel d'application interactif** — guide intégré en 45 étapes répartis sur 9 modules avec recherche de table des matières en direct couvrant toutes les fonctionnalités de Ketharune.
- **Writing Academy** — créateur de cours personnalisés (rôle, format, profondeur) : 38 modules (24 de base + 14 formats), 170 leçons, 85 termes de glossaire, 42 questions de quiz organisées (plus des examens terminologiques dynamiques avec remédiation ciblée) et 44 exercices pratiques avec notation déterministe locale instantanée. Accessible depuis l'écran d'accueil par défaut, avec une bascule facultative dans les projets.
- **Music & Ambient Player** : liste de lecture Lofi Hip Hop groupée (50 pistes), trois enregistrements d'ambiance de 10 minutes (pluie, café, cheminée), bruit de mise au point profonde et sons de machine à écrire. Téléchargez votre propre musique (MP3, WAV, OGG, FLAC, M4A), vos favoris, vos listes de lecture personnalisées, la file d'attente Up Next, la recherche de ± 10 s, les préréglages d'égalisation 3 bandes, la minuterie de mise en veille avec fondu, le volume en pourcentage et une fenêtre flottante déplaçable.
- **Co-auteur local de l'IA (facultatif)** — se connecte à Ollama local (détecté automatiquement au démarrage), LM Studio, OpenAI, OpenRouter, Groq ou toute API compatible OpenAI. Le contexte du projet envoyé au modèle peut être visualisé et modifié manuellement.

## Apparence et polices

- **Mode d'interface utilisateur Crystal Glass** — interface optique en verre dépoli en option sur les 5 designs et 3 thèmes avec profondeur/flou réglable (25 à 100 %), 5 teintes de réfraction (`Auto`, `Crystal`, `Aurora`, `Warm`, `Prism`), des bords spéculaires et de subtils reflets caustiques réactifs au pointeur.
- 5 présentations d'interface utilisateur distinctes (Classique, Minimal, Book Studio, Zen Focus, Cyber ​​Cockpit) avec différentes structures, fenêtres et conceptions de lecteurs.
- 3 thèmes (clair, foncé, sépia) et 20 préréglages de couleurs.
- Paramètres de police indépendants pour le texte de l’interface utilisateur, les titres et les chiffres/codes à espacement fixe – distincts de votre police d’écriture.
- Plus de 255 polices d'éditeur (201 polices système classiques et hors ligne regroupées), galerie avec recherche, catégories, favoris et entrée de police système personnalisée.
- Textures d'arrière-plan, image d'arrière-plan personnalisée avec flou, rayons personnalisables, ombres, bordures, échelle de l'interface utilisateur (80 à 140 %), densité, CSS personnalisé, profils d'apparence enregistrés et importation/exportation JSON.

## Langues (26)

L'interface, les messages backend, les modèles et la Writing Academy sont traduits en 26 langues :

- Русский, English, Español, Français, Deutsch, Português, Italiano, العربية (RTL), हिन्दी, Bahasa Indonesia, Türkçe, Tiếng Việt, 日本語, 中文, 한국어.
- Հայերեն, Қазақша, Українська, Беларуская, Oʻzbekcha, Azərbaycanca, Кыргызча, Тоҷикӣ, Türkmençe, Română, ქართული.

## Exporter et importer

- **Exportation :** DOCX, PDF, EPUB, HTML, Markdown, Fountain, ODT, RTF, LaTeX, FDX (`.fdx`), archives de manuscrits (`.scriv`), plus CSV, OPML 2.0, SVG, PNG et JSON pour les cartes, les graphiques et la base de données.
- **Importer :** tout type/extension de fichier via Binder ou glisser-déposer, dossiers Markdown (en préservant toutes les extensions, les actifs binaires, `.canvas` et les coordonnées graphiques), archives de manuscrits (`.scriv`), `.json`, `.txt`, `.md`.

## Installation

Les binaires `v0.3.0` prédéfinis sont publiés sur [GitHub Releases](https://github.com/Vestevi/Ketharune/releases). Les sommes de contrôle d'intégrité se trouvent dans [SHA256SUMS.txt](../../SHA256SUMS.txt).

### Windows (10/11, x64)

| Option | Déposer | Remarques |
|---|---|---|
| Installateur (NSIS) | `Ketharune-setup.exe` | Sélection de la langue et détection des versions existantes |
| Installateur (MSI) | `Ketharune_0.3.0_x64_en-US.msi` | Package d'installation Windows standard |
| Portable | `Ketharune portable windows v0.3.0.zip` | Aucune installation requise ; `portable.txt` stocke les données dans `KetharuneData` à côté de l'exe |

### Linux (x64)

Les packages sont construits par [linux-build.yml](../../.github/workflows/linux-build.yml) :

```bash
# Ubuntu / Debian
sudo dpkg -i ketharune_0.3.0_amd64.deb

# Fedora / openSUSE
sudo rpm -i ketharune-0.3.0-1.x86_64.rpm

# AppImage
chmod +x ketharune_0.3.0_amd64.AppImage && ./ketharune_0.3.0_amd64.AppImage
```

### Android (8.0+, versions APK signées)

- `ketharune-0.3.0-arm64-v8a.apk` (appareils les plus modernes)
- `ketharune-0.3.0-armeabi-v7a.apk` (ARMv7)
- `ketharune-0.3.0-x86_64.apk` / `ketharune-0.3.0-x86.apk` (tablettes et émulateurs x86)
- `ketharune-0.3.0-universal.apk` (APK universel)

## Raccourcis clavier

| Raccourci | Action |
|---|---|
| `Ctrl + ,` | Ouvrir/fermer les paramètres depuis n'importe quelle vue |
| `Ctrl + K` | Palette de commandes |
| `Ctrl + S` | Enregistrer le projet |
| `Ctrl + Shift + F` | Rechercher et remplacer dans l'ensemble du projet |
| `Ctrl + F` / `Ctrl + H` | Rechercher/remplacer dans le document actuel |
| `Ctrl + Shift + N` | Bloc-notes |
| `Ctrl + B` / `Ctrl + I` | Gras / italique |
| `[[` | Saisie semi-automatique du lien Wiki |
| `/` | Commandes slash dans l'éditeur |
| `Alt + ← / →` | Précédent / Suivant dans l'historique du document |
| `Ctrl + Enter` | Exécuter une requête SQL |
| `F11` / `Esc` | Entrer/sortir du mode de mise au point |
| `Ctrl + /` | Liste des raccourcis clavier |

## Emplacements des données

- Fenêtres : `%APPDATA%\dev.ketharune.desk\projects`
- Linux : `~/.local/share/dev.ketharune.desk/projects`
- Mode portable : `KetharuneData` à côté de `Ketharune.exe` (lorsque `portable.txt` est présent)
- Paramètres : `localStorage['ketharune.settings']`
- Musique téléchargée : `IndexedDB` dans WebView

## Pile technologique

- Frontend : React 18, TypeScript 5.8, Vite 6, Tailwind CSS 3, Zustand, Lucide Icons
- Backend : Rust, Tauri 2, SQLite 3 (`rusqlite`), `reqwest` (`rustls-tls`), `zip`, `printpdf`
- Plateformes : Windows (WebView2), Linux (WebKitGTK 4.1), Android (WebView)

## Construire à partir de la source

Exigences : Node.js 18+, Rust 1.82+ et Cargo ([rustup.rs](https://rustup.rs/)). Sous Linux, vous avez également besoin de `libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev` et `libgtk-3-dev`. Pour Android : SDK Android et NDK 27.

Sous Windows, vous pouvez exécuter [install-and-run.bat](../../install-and-run.bat) ou exécuter les commandes manuellement :

```bash
npm install
npm run dev       # frontend in browser
npm run tauri dev # full desktop app
```

Chèques :

```bash
npx tsc --noEmit
npm test
cd src-tauri && cargo test
```

Versions de version :

```bash
npx tauri build --bundles msi,nsis      # Windows
npx tauri build --bundles deb,rpm,appimage # Linux
npx tauri icon "public/Ketharune icon.png" # regenerate icons
```

## Contribuer

Le workflow et les contrôles sont décrits dans [CONTRIBUTING.md](../../CONTRIBUTING.md). Les rapports de bugs et les idées de fonctionnalités appartiennent à [GitHub Issues](https://github.com/Vestevi/Ketharune/issues).

## Auteur et licence

Auteur : [Vestevi](https://github.com/Vestevi)  
Licence : [GNU GPLv3](../../LICENSE) — © 2026 Vestevi
