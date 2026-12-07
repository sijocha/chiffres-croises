# Somme Toute

**Somme Toute** est une webapp de jeu de société pour smartphone, inspirée des **Chiffres Croisés** (Armand Jammot, Jeux Robert Laffont, 1975) : des tuiles numérotées à croiser pour tomber sur des nombres cibles. Adaptation libre et non officielle.

## Jouer
- **Contre des bots** : 1 à 3 bots (facile, moyen, fort).
- **À plusieurs sur un téléphone** : 2 à 4 joueurs, chevalet caché entre deux tours.
- **En ligne** : créez une partie, envoyez le code ou le lien `?join=CODE`, jusqu'à 4 joueurs, sans compte.

## Règles (résumé)
Trois nombres cibles sont tirés. À son tour, on pose des jetons (1 à 20) sur une ligne ou une colonne ; chaque alignement formé doit avoir pour somme une cible. Une combinaison rapporte la cible + le nombre de jetons, multipliée par les cases ×2 / ×3, avec +10 sur les cases vertes et +30 si l'on vide son chevalet.

Variantes : cibles tournantes, course aux points, cibles secrètes, chrono, indices, échange libre. Plateaux : Classique 15×15, Original 17×17, Express 11×11, Diamant, Croix, Archipel. Thèmes (tables de jeu) : Automatique, Craie (chêne clair), Nuit (tapis vert), Brume, Soleil, Abysse, Graphite (noir, blanc et orange).

## Technique
HTML/CSS/JS sans compilation. `js/engine.js` (règles, score, IA) est testé par `node tests/engine.test.js`. Le jeu en ligne utilise un projet Supabase dédié, « somme-toute » (fonctions `cc_create`, `cc_get`, `cc_update`, `cc_list`, `cc_chat_send`, `cc_chat_list` + diffusion temps réel pour les coups, les réactions et la discussion). Voir `supabase/schema.sql`. Les notifications appli fermée passent par la fonction serveur `cc-notify` (Web Push). Les bots calculent dans un Web Worker (`js/worker.js`). Habillage « jeu de société » : plateau imprimé, pions en plastique, chevalet en bois. Polices Fraunces, Fredoka et Nunito (SIL OFL, voir `fonts/LICENSES`).
