# À Deux en Cuisine

Application mobile (PWA) pour gérer à deux la liste de courses, le calendrier des repas et le carnet de recettes. Les données sont stockées dans Supabase et synchronisées en temps réel entre les deux téléphones.

## Fonctionnalités

- **Courses** : ajout rapide, regroupement par rayon, cases à cocher en magasin, notes par article, consultable et modifiable hors ligne (les modifications sont envoyées au retour du réseau).
- **Calendrier** : à partir du 1er septembre 2026, vue semaine (matin / midi / soir) et vue mois, historique des repas passés et planification des repas à venir.
- **Recettes** : ingrédients structurés, tags, recherche par plat, ingrédient ou thème (insensible aux accents), section Inspiration.
- **Planification → courses** : « Générer les courses » ajoute les ingrédients des recettes planifiées de la semaine, sans doublonner ce qui est déjà dans la liste.
- **Frigo à vin** : plan du frigo (étages et places configurables), fiches des vins avec photo de l'étiquette, maturité (à garder, prêt, à son apogée, à boire vite, passé), « Qu'est-ce que j'ouvre ce soir ? », « J'ai ouvert celle-ci » avec annulation et note de dégustation, liste avec recherche, filtres et tris. Gratuit et sans IA : les dates de dégustation et les suggestions viennent de règles intégrées (`src/lib/wineRules.ts`, `src/lib/wineTonight.ts`) et sont présentées comme des estimations modifiables.
  - V2 : vin conseillé sur les fiches recettes et sous les repas du calendrier, accord inversé (« Avec quoi la boire ? »), vue Cave (valeur, plus-value, matrice valeur × urgence, répartitions, bouteilles réservées), journal de dégustation dont les notes influencent les suggestions, alertes, et carte des vins pour les invités (`/#carte=<jeton>`, servie par `api/carte.ts` sans aucun prix).

## Mise en place

### 1. Supabase

1. Créez un projet sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, collez et exécutez le contenu de `supabase/schema.sql` (tables, index, accès, temps réel). Le script peut être relancé sans risque.
3. Dans **Project Settings → API**, récupérez l'URL du projet et la clé `anon`.
4. Pour le Frigo à vin, exécutez aussi `supabase/migrations/001_frigo_a_vin.sql` (tables, dossier de photos `wine-photos`, temps réel). Le script n'ajoute que des éléments nouveaux et peut être relancé ; attention, sa dernière partie réinsère les 14 vins de départ s'ils ont été supprimés. Puis `supabase/migrations/002_frigo_a_vin_v2.sql` (liens invités).

### 2. En local

```bash
npm install
cp .env.example .env.local   # puis renseignez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY
npm run dev
```

### 3. Mise en ligne (Vercel, Netlify…)

- Commande de build : `npm run build` — dossier publié : `dist`
- Variables d'environnement : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`

Sur chaque téléphone, ouvrez l'adresse du site puis « Ajouter à l'écran d'accueil » pour installer l'application.

## Sécurité

Il n'y a pas de comptes : toute personne qui connaît l'adresse de l'application peut lire et modifier les données. Ne partagez l'adresse qu'entre vous deux.

- La clé `anon` est publique par nature : elle est incluse dans le code envoyé au navigateur. Avec elle, n'importe qui peut lire, modifier ou supprimer toutes les tables, y compris la cave et ses prix.
- Carte invités : la fonction `api/carte.ts` ne lit que des colonnes sans prix et vérifie que le lien n'est pas désactivé. Mais tant que l'app n'a pas de comptes, la clé `anon` permet toujours de lire les prix directement : le lien protège contre un invité curieux, pas contre quelqu'un qui fouille le code de l'app.
- Les photos du Frigo à vin sont dans un dossier public : chaque photo a une adresse aléatoire impossible à deviner, mais visible par qui possède le lien.
- La vraie protection demanderait une connexion (Supabase Auth) ou de faire passer les écritures par des fonctions serveur.
