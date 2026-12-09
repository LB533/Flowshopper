Tu vas construire le site d'une boutique en ligne dans ce projet Next.js. Tout ce qui a été décidé en conception est dans les fichiers du kit, à la racine du projet :

- `docs/SPEC.md` : la spécification complète (concept, style, interface ordinateur et téléphone, transitions, intérieurs, panier). **Lis-la entièrement avant d'écrire du code. Elle fait foi.**
- `public/images/ile-desktop.png` (1376×768), `ile-mobile.png` (768×1376) et `ile-pliant.png` (928×1152) : les illustrations de l'île pour ordinateur, téléphone et téléphone pliant, à utiliser telles quelles.
- `src/data/places.ts` : les 5 lieux (slug, nom, type maison/stand, couleurs, texte), avec les positions des zones cliquables, des portes et des étiquettes en % de chacune des 3 images, plus `pickVariant()` qui choisit l'image selon le ratio de l'écran.
- `src/data/products.ts` : des produits factices.
- `src/components/scenes/SalonScene.tsx`, `StandScene.tsx` et `CampfireScene.tsx` : les décors du salon, du stand du marché et du feu de camp (SVG prêts à l'emploi).
- `docs/mockups/*.dc.html` : les maquettes validées. Ce sont des fichiers d'éditeur de design qui ne s'ouvrent pas dans un navigateur, mais leur code sert de référence pour les valeurs exactes.

## Ce que je veux

Une page d'accueil où l'île illustrée remplit l'écran. Chaque maison est une rubrique.

- **Clic sur une maison** : la caméra zoome sur la porte, la porte s'illumine, la caméra entre, puis on arrive dans le salon de la maison. Les produits sont au premier plan.
- **Clic sur le marché** ou **sur le feu de camp** : ce sont des lieux en plein air (stand du marché, feu de camp sur la plage au coucher du soleil), sans porte ni intérieur.
- Le site fonctionne **sur ordinateur, téléphone et téléphone pliant**, avec une image, une interface et des cadrages adaptés à chacun. L'image change en direct quand on plie ou déplie le téléphone. Tout est décrit dans la SPEC (sections 3 à 7).

## Stack et contraintes

- Next.js (App Router), TypeScript strict, Tailwind CSS. Utilise Framer Motion seulement si ça simplifie les transitions ; des transitions CSS suffisent sinon.
- Polices via `next/font/google` : Outfit et Inter.
- Images via `next/image`, l'île en `priority`.
- Composants clients seulement là où il faut de l'interaction (île, intérieurs, panier).
- État du lieu ouvert reflété dans l'URL : le bouton Retour ressort de la maison, et un lien direct ouvre l'intérieur sans animation.
- Respecter `prefers-reduced-motion`.
- Accessibilité :
  - de vrais boutons ;
  - des cibles d'au moins 44 px ;
  - un focus visible ;
  - des `aria-label` sur les boutons-icônes ;
  - un texte alternatif sur l'île.
- Ne pas inventer de contenu : garder les emplacements `[NOM DE LA BOUTIQUE]`, `[PRIX]` et `[...]`.
- Ne pas redessiner l'île, ne pas ajouter de personnages, et garder le style lisse et mature décrit dans la SPEC (pas de contours épais, ni d'ombres dures, ni de style enfantin).

## Étapes

1. Lis `docs/SPEC.md` et les fichiers du kit. Si le projet n'est pas encore initialisé, initialise Next.js + TypeScript + Tailwind en **gardant** les fichiers du kit. Ajoute à `CLAUDE.md` un résumé de la SPEC pour les prochaines sessions.
2. Mets en place les design tokens (couleurs, verre dépoli, rayons, polices) et la mise en page globale.
3. Construis l'île :
   - le conteneur au ratio de l'image qui couvre l'écran (formule en SPEC §3) ;
   - le choix de l'image ordinateur, téléphone ou pliant avec `pickVariant()`, recalculé au redimensionnement ;
   - les hotspots, les étiquettes flottantes et la lueur au survol ;
   - la barre du haut ;
   - le menu des lieux (en haut sur ordinateur, barre « Où veux-tu aller ? » en bas sur téléphone).
4. Construis les transitions caméra exactement comme en SPEC §6 : échelles, durées, courbes, lueur de porte, voile chaud, cas du marché et sortie.
5. Construis les intérieurs (SPEC §7) :
   - `SalonScene` avec les couleurs du lieu, `StandScene` pour le marché, ou `CampfireScene` pour le feu de camp ;
   - le panneau produits à droite sur ordinateur, ou le panneau en verre au premier plan sur téléphone avec le décor en plein écran derrière ;
   - « Notre histoire » sans produits.
6. Ajoute le panier global persistant (SPEC §8) et le compteur dans toutes les barres.
7. Vérifie le résultat :
   - `npm run build` et le lint passent sans erreur ;
   - fais des captures à 1440×804, 390×844 et 673×841 (pliant) de l'île, d'une maison et du marché, puis compare-les aux maquettes ;
   - vérifie que chaque zoom vise bien la bonne porte, sur les trois formats.

Avant de coder, donne-moi un plan court (arborescence des fichiers et composants). Ensuite, avance étape par étape et montre-moi le résultat de chaque étape.
