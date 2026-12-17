# IRON SYSTEM

Application de musculation personnelle, installable sur Android (PWA), **100 % hors ligne**, sans compte, sans serveur, sans abonnement.
Suivi des séances en deux phases, historique, records, poids corporel, graphiques et progression « Hunter » (XP, niveaux, rangs E → S).

---

## 1. Installer sur un Samsung Android

Une PWA doit être ouverte **une fois** depuis une adresse HTTPS pour pouvoir s'installer (voir § 2 pour la mettre en ligne gratuitement).

1. Ouvrir l'adresse de l'application dans **Chrome**.
2. Attendre le message « Application prête hors ligne ».
3. Menu **⋮** → **Ajouter à l'écran d'accueil** → **Installer** (ou appuyer sur la bannière « Installer l'application » si elle apparaît).
4. L'icône IRON SYSTEM apparaît sur l'écran d'accueil. L'application s'ouvre en plein écran et fonctionne en mode avion.

> Samsung Internet fonctionne aussi (menu ☰ → **Ajouter la page à** → **Écran d'accueil**). Chrome est recommandé.
> Vos données restent liées au navigateur utilisé pour l'installation.

**Important :** désinstaller l'application ou « Effacer les données » de Chrome supprime aussi vos données. Exportez régulièrement une sauvegarde (Profil → Exporter). L'application vous indique la date du dernier export.

## 2. Mise en ligne gratuite (une seule fois)

Le dossier `dist/` (fourni prêt à l'emploi dans `iron-system-dist.zip`) est un site statique : n'importe quel hébergeur HTTPS gratuit convient. Aucune donnée personnelle n'est envoyée à l'hébergeur : il ne sert que les fichiers de l'application.

### Option A — Cloudflare Pages (possible depuis le téléphone)
1. Créer un compte gratuit sur dash.cloudflare.com.
2. **Workers & Pages** → **Create** → **Pages** → **Upload assets**.
3. Donner un nom (ex. `iron-system`) et déposer **`iron-system-dist.zip`**.
4. L'application est disponible sur `https://iron-system.pages.dev` (ou similaire).
5. Pour une mise à jour : **Create new deployment** avec le nouveau zip.

### Option B — GitHub Pages (déploiement automatique)
1. Créer un dépôt GitHub et y pousser ce dossier (branche `main`).
2. **Settings → Pages → Source : GitHub Actions**.
3. Le workflow `.github/workflows/deploy.yml` lance les tests, construit et publie à chaque push.
4. Adresse : `https://<utilisateur>.github.io/<dépôt>/` (ici : https://mousse131.github.io/Iron-syst-me/).

L'application utilise des chemins relatifs et une navigation par `#` : elle fonctionne à la racine d'un domaine comme dans un sous-dossier, sans configuration.

## 3. Mises à jour

Quand une nouvelle version est publiée, un bandeau « Mise à jour disponible » apparaît. **Mettre à jour** recharge l'application ; la base IndexedDB n'est jamais touchée par une mise à jour (testé automatiquement).

---

## 4. Utilisation

| Onglet | Rôle |
|---|---|
| **System** | Rang, niveau, XP, séance du jour (bouton principal), semaine en cours, quêtes, dernière séance, dernier record |
| **Entraînement** | Les séances du programme actif ; reprise d'une séance en cours |
| **Programme** | Séances, jours, exercices, séries/répétitions/repos/notes, ordre, plusieurs programmes, bibliothèque d'exercices |
| **Progression** | Aperçu, graphiques par exercice, historique (corrigeable), poids, profil Hunter |
| **Profil** | Profil, unité kg/lb, sons, vibrations, animations, barème XP et rangs, sauvegarde/restauration |

### Séance en deux phases
- **Phase A — pendant la séance** : liste des exercices avec séries, fourchette de répétitions, dernières performances, fiche consultable, chrono de repos facultatif. Un seul geste : **EXERCICE TERMINÉ**. Aucune saisie.
- **Phase B — fin de séance** : pour chaque exercice, saisie charge × répétitions, ajout/suppression de séries, statut Réalisé / Partiel / Non réalisé, commentaire.
  Les valeurs préremplies (dernière séance) sont des **suggestions grisées** : un exercice n'est enregistré que si vous appuyez sur **Confirmer ces valeurs**.
- **Récapitulatif** obligatoire (durée, exercices, séries, volume, records, XP) puis **Confirmer et enregistrer**.

Fermeture accidentelle, mise en veille, retour à l'application : la séance et le brouillon de saisie sont enregistrés à chaque action et un bandeau « Reprendre » apparaît.

### Calculs
- **Volume** = Σ (charge × répétitions). Indicateur de suivi, pas une mesure directe de la croissance musculaire.
- **Records** (recalculés depuis l'historique, donc toujours justes après correction) : charge maximale, meilleures répétitions à une charge déjà utilisée, meilleur volume d'une séance. Aucun record n'est affiché pour la toute première séance d'un exercice.
- **1RM estimé** (Epley) : affiché séparément, toujours étiqueté comme estimation.

### Système Hunter (XP uniquement)
| Événement | XP (configurable) |
|---|---|
| Séance complète | 100 |
| Séance partielle | proportionnelle aux séries prévues réalisées (les séries en plus ne rapportent rien) |
| Record(s) personnel(s) | 10 par record, plafonné à 20 par séance |
| Objectif hebdomadaire (4 séances) | 50, une fois par semaine |

- Niveau n → n+1 : 100 + 40 × (n − 1) XP. Rythme typique : niveau 10 en ~5 semaines, 20 en ~4 mois, 50 en ~2 ans.
- Rangs E (1), D (5), C (12), B (22), A (35), S (50) : seuils modifiables. Symboliques.
- **Anti-double récompense** : chaque gain est une ligne d'un registre à clé unique (`session:<id>`, `pr:<id>`, `week:<lundi>`). Corriger, consulter ou supprimer une séance ne crée ni ne retire jamais d'XP. Aucune pénalité, aucune perte d'XP.

### Poids corporel
Ajout en deux gestes, date passée possible, commentaire, modification, suppression ; chaque mesure est une ligne distincte (jamais d'écrasement). Poids actuel, dernière saisie, première mesure, écart, variation sur 30 jours, objectif facultatif, graphique 1 mois / 3 mois / 6 mois / 1 an / tout, moyenne mobile 7 jours en pointillés (à partir de 4 mesures). Le poids initial du profil (87 kg) n'est **pas** une mesure datée.

### Sauvegarde
- **Exporter** : fichier JSON complet (profil, paramètres, programmes, exercices, séances, séries, poids, registre XP + records, niveau et rang calculés). Sur Android, **Partager…** permet de l'envoyer vers Drive, un e-mail, etc.
- **Importer** : vérification du format, de la version et des données → aperçu → avertissement → case « J'ai compris » → instantané automatique des données actuelles → remplacement en une transaction.
- Les 5 derniers instantanés sont restaurables depuis Profil.

---

## 5. Développement

```bash
npm install
npm run dev          # serveur de développement
npm test             # 45 tests unitaires et d'intégration (Vitest + fake-indexeddb)
npm run build        # vérification TypeScript + build PWA dans dist/
npm run test:e2e     # 28 vérifications de bout en bout (Playwright, Chrome mobile émulé)
npm run icons        # régénère les icônes (Python + cairocffi)
```

Architecture détaillée : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

```
src/
  domain/    logique pure testée : volume, records, séance, XP/rangs, quêtes, poids, sauvegarde, unités, dates
  services/  opérations IndexedDB transactionnelles : séances, données, sauvegarde
  db/        schéma Dexie versionné (migrations) + initialisation
  data/      bibliothèque d'exercices et programme initial
  components/ UI : cartes, feuilles, graphiques SVG, schéma musculaire, annonces de niveau
  screens/   System, Entraînement, Séance, Programme, Bibliothèque, Progression, Poids, Profil
```

**Faire évoluer la base** : ne jamais modifier `version(1)` dans `src/db/database.ts` ; ajouter `version(2).stores(...).upgrade(...)`. **Faire évoluer le format de sauvegarde** : incrémenter `BACKUP_FORMAT` et ajouter une fonction dans `MIGRATIONS` (`src/domain/backup.ts`).

## 6. Ce qui a été testé, et comment

| Domaine | Vérifié automatiquement |
|---|---|
| Installation | Compilation TS, manifest, Service Worker, **aucune erreur d'installabilité Chrome** (`Page.getInstallabilityErrors`) |
| Hors ligne | Rechargement complet sans réseau, démarrage d'une séance hors ligne |
| Mise à jour | Nouveau build publié → bandeau → mise à jour → données intactes |
| Entraînement | Démarrage, affichage, anciennes performances, cocher, fiche, fermeture/reprise, brouillon persistant, saisie finale, ajout/suppression de séries, séance partielle, volume (1 395 kg), séance sans exercice, série sans répétition, charge 0, double appui |
| Progression | Records (pas de faux record), graphiques, correction d'une séance passée sans XP en plus, exercice retiré du programme toujours dans l'historique |
| Poids | Ajout, mesure ancienne, modification, suppression, écart, variation 30 j, moyenne mobile, filtres |
| RPG | XP proportionnelle, montée de niveau, déblocage de rang (animation), bonus hebdomadaire unique, aucune perte d'XP |
| Sauvegarde | Export, fichier invalide / non-JSON / version future refusés, restauration complète sur un autre profil Chrome, sauvegarde ancienne ou partielle, conservation après redémarrage |

**Non vérifiable ici :** l'installation sur votre Samsung physique. Elle a été vérifiée dans Chrome avec émulation Galaxy (critères d'installabilité de Chrome), mais le premier vrai test sur votre téléphone reste à faire de votre côté.
