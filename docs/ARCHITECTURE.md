# IRON SYSTEM — Architecture

## Pile technique

| Rôle | Choix | Pourquoi |
|---|---|---|
| UI | React 18 + TypeScript | demandé, typage strict des données sportives |
| Build | Vite 5 | rapide, sortie statique |
| Style | Tailwind CSS 3 | thème sombre cohérent, pas de CSS mort |
| Base locale | IndexedDB via **Dexie 4** | migrations versionnées natives, transactions, requêtes réactives (`useLiveQuery`) |
| Hors ligne | **vite-plugin-pwa** (Workbox, mode `generateSW`) | précache de tous les fichiers générés, mise à jour contrôlée |
| Navigation | routeur par hash maison (~40 lignes) | aucun réglage serveur, fonctionne sur GitHub Pages et hors ligne |
| Graphiques | composants SVG maison | légers, hors ligne, adaptés au tactile |
| Tests | Vitest (+ fake-indexeddb) et Playwright (Chrome mobile émulé) | logique, base et parcours réels |

Aucune dépendance payante, aucun appel réseau à l'exécution.

## Arborescence

```
src/
  main.tsx, App.tsx, index.css
  router.ts                 navigation (hash)
  db/
    database.ts             schéma Dexie + migrations
    seed.ts                 données initiales (1er lancement uniquement)
  data/                     bibliothèque d'exercices, programme initial, muscles
  domain/                   logique PURE, sans IndexedDB (testée unitairement)
    dates.ts  units.ts  volume.ts  records.ts  workout.ts
    xp.ts (niveaux, rangs, barème)  quests.ts  weight.ts  backup.ts
  services/                 opérations en base (transactions)
    profile.ts  programs.ts  exercises.ts  workouts.ts  weight.ts  xp.ts  backup.ts
  components/               UI réutilisable (cartes, barres, feuilles, graphiques…)
  screens/                  SYSTEM, ENTRAÎNEMENT, PROGRAMME, PROGRESSION, PROFIL
tests/
  unit/                     Vitest
  e2e/                      Playwright
```

## Modèle de données (IndexedDB « iron-system »)

| Table | Clé | Contenu |
|---|---|---|
| `profile` | `id='me'` | nom du chasseur, âge, taille, poids initial (sans date), objectif, salle, objectif de poids facultatif |
| `settings` | `id='app'` | unité, repos, sons, vibrations, animations, barème XP, seuils de rangs, programme actif |
| `exercises` | `id` stable | nom, groupe, muscles, matériel, description, consignes, illustration locale facultative, archivé |
| `programs` | `id` | nom, séances (`days[]` : nom, jour de semaine ou aucun, exercices avec séries/rép./repos/notes) |
| `workouts` | `id` | séance : statut `active` → `review` → `done`, exercices prévus (instantané), cochés, résultats confirmés, horodatages |
| `bodyweights` | `id` | date, poids (kg), commentaire |
| `xpLedger` | **clé déterministe** | une ligne par récompense (`session:<id>`, `pr:<id>`, `week:<lundi>`) |

Principes :
- **Identifiants stables** : l'historique référence `exerciseId` **et** garde le nom au moment de la séance. Supprimer un exercice du programme ne touche jamais l'historique ; supprimer de la bibliothèque = archiver.
- **Poids en kg** en base ; l'unité choisie n'affecte que l'affichage.
- **Records non stockés** : recalculés depuis l'historique, donc toujours justes après une correction.
- **XP = registre** : la clé déterministe rend une double récompense impossible (insertion refusée si la clé existe). Une correction de séance ne touche jamais le registre. Aucune ligne négative.

## Séance en deux phases

1. **Phase A** (`active`) : liste, cocher « Exercice terminé », fiche consultable, chrono global calculé depuis `startedAt`. Chaque action est écrite immédiatement en base.
2. **Phase B** (`review`) : saisie. Les valeurs préremplies sont des **suggestions** affichées en grisé ; un exercice n'est enregistré que s'il est **confirmé** par l'utilisateur.
3. **Finalisation** : récapitulatif, confirmation obligatoire, puis une seule transaction (statut `done` + XP). Un double appui est sans effet (la transaction vérifie le statut).

Fermeture de l'app à tout moment : la séance `active`/`review` reste en base et un bandeau « Reprendre » s'affiche.

## PWA

- `manifest.webmanifest` : nom, icônes 192/512 + maskable, `display: standalone`, thème noir, `start_url: ./`.
- Service Worker Workbox : précache de tout le build (HTML, JS, CSS, icônes, illustrations). Aucune ressource distante.
- Mise à jour : le nouveau SW attend ; un bandeau « Mise à jour disponible » propose de recharger. IndexedDB n'est jamais touchée par une mise à jour.
- `navigator.storage.persist()` demandé pour limiter les purges du navigateur.

## Sauvegardes

- Export JSON complet : `{ app: "iron-system", format, appVersion, exportedAt, data: {…}, derived: { records, xp, level, rank } }`.
- Import : lecture → vérification (format, version, structure, valeurs) → normalisation des anciennes versions → aperçu → avertissement → confirmation → **instantané automatique des données actuelles** → remplacement en une transaction.
- `derived` est informatif ; à l'import les records et le niveau sont recalculés.
