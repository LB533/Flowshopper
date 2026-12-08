# Spécification — Boutique « île interactive »

Ce document fixe tout ce qui a été décidé pendant la conception des maquettes. Il fait foi : en cas de doute, suivre ce document plutôt que d'inventer.

## 1. Concept

Une boutique en ligne dont la page d'accueil est **une île illustrée** (style « cosy island life », rendu 3D doux, façon jeu vidéo de vie sur une île).

- Chaque **maison** de l'île est une rubrique de la boutique.
- Au clic sur une maison, la caméra **zoome sur sa porte**, la porte **s'illumine** (lumière chaude), la caméra **entre**, puis on arrive dans le **salon** de la maison. Les produits sont affichés au premier plan, avec le salon en décor.
- Le **marché** n'est pas une maison : au clic, on zoome sur l'étal et on arrive sur un **stand en plein air**. Il n'y a ni porte, ni lumière chaude, ni intérieur.
- Le **feu de camp** sur la plage est aussi un lieu en plein air (« Catégorie 3 ») : on zoome sur le feu et on arrive sur une **scène de feu de camp au coucher du soleil**.
- Les personnages animaux font partie de l'illustration de l'île. Il n'y a pas de vendeurs dessinés à part.

## 2. Lieux (voir `src/data/places.ts`)

| slug | Nom affiché | Type | Accent | Murs | Contenu |
|---|---|---|---|---|---|
| `nouveautes` | Nouveautés | maison (toit rouge) | `#B5524A` | `#F6E3D3` | produits |
| `categorie-1` | Catégorie 1 | maison (toit bleu, en haut) | `#4E6E9E` | `#E2E9F2` | produits |
| `le-marche` | Le marché | **stand** | `#5F9C94` | `#E5F0EC` | produits / promos |
| `categorie-2` | Catégorie 2 | maison jaune (centre) | `#C9962F` | `#F7EBCF` | produits |
| `categorie-3` | Catégorie 3 | **feu de camp** (plage) | `#C8643B` | `#F6E1CF` | produits |
| `notre-histoire` | Notre histoire | maison jaune (droite) | `#B98236` | `#F5E8D2` | texte de présentation, pas de produits |

Les noms « Catégorie 1/2 », les textes entre crochets `[...]`, les prix `[PRIX]` et `[NOM DE LA BOUTIQUE]` sont des **emplacements à remplir** : il ne faut pas inventer de contenu.

## 3. Images

- `public/images/ile-desktop.png` : 1376×768, paysage, pour ordinateur et tablette en paysage.
- `public/images/ile-mobile.png` : 768×1376, portrait, pour téléphone. Le marché y est **en bas à gauche, sur la plage**.
- `public/images/ile-pliant.png` : 928×1152, presque carré, pour **téléphone pliant ouvert** et tablette en portrait. Le marché y est **en haut**, à côté de la maison jaune de droite.
- Les positions des zones cliquables, des portes et des étiquettes sont dans `places.ts`, **en % de l'image**. Elles ne sont justes que si l'image garde ses proportions (pas de déformation).
- Utiliser `next/image` (`priority`, `sizes="100vw"`) pour l'optimisation WebP/AVIF. Les PNG sources font environ 2 Mo.

### Cadrage de l'île

L'île **remplit l'écran** à la manière de `object-fit: cover`, tout en gardant les hotspots alignés. Pour cela, l'image et ses hotspots sont dans un même conteneur dimensionné au ratio de l'image, qui couvre le viewport et est centré :

```
largeur = max(100vw, 100dvh × ratio) ; hauteur = largeur / ratio ; centré (left/top 50% + translate -50%)
```

- **Choix de l'image** : prendre celle dont le ratio est le plus proche de celui de l'écran (`pickVariant()` dans `places.ts`), et le recalculer au redimensionnement et quand on plie ou déplie le téléphone. En pratique :
  - ratio inférieur à environ 0,67 → `mobile` ;
  - entre 0,67 et 1,2 → `foldable` (pliant ouvert, iPad en portrait) ;
  - au-delà → `desktop`.
- Chaque variante a ses propres positions (`desktop`, `mobile`, `foldable` dans `places.ts`).
- Sur téléphone, environ 40 px sont rognés de chaque côté. Sur pliant, presque rien. Toutes les portes restent visibles.

## 4. Direction artistique (style partout identique)

Le style est lisse, mature et lumineux, **pas enfantin**. Il n'y a ni contours épais, ni ombres dures « en relief », ni motifs à pois.

- **Polices** (next/font/google) : **Outfit** (titres, boutons, étiquettes ; 400–700) et **Inter** (texte ; 400–600).
- **Couleurs**
  - texte `#3B2F22` ; texte secondaire `#6B5A45` ; texte discret `#7A6A55`
  - bouton principal (Ajouter, Panier) : fond `#2F4A3A`, texte blanc
  - fond de page des intérieurs : `#F4ECDD`
- **Verre dépoli** (barres, étiquettes, panneaux) :
  - fond `rgba(255,255,255,.72)` ; `backdrop-filter: blur(14px)`
  - bordure `1px solid rgba(255,255,255,.65)` ; ombre `0 10px 30px rgba(20,40,60,.16)`
  - Panneau produits mobile : fond `rgba(255,255,255,.5)`, `blur(18px) saturate(1.2)`.
- **Rayons** : boutons 10–12 px ; cartes produit 16 px ; panneaux 22–26 px.
- **Cartes produit** : fond blanc (`.88` d'opacité sur mobile) ; ombre `0 6px 18px rgba(40,25,10,.1)` ; vignette 120 px de haut en dégradé blanc → couleur des murs du lieu.
- **Accessibilité** : de vrais `<button>` et `<a>`, des cibles d'au moins 44 px et un focus visible. `aria-label` sur les boutons-icônes (« Panier, N articles »). Texte alternatif sur l'île. Contraste AA.

## 5. Île — interface

**Ordinateur**
- **Barre en verre en haut** (marges 24 px, rayon 16) avec :
  - `[NOM DE LA BOUTIQUE]` (Outfit 600, 20 px) ;
  - un bouton par lieu, qui déclenche la même entrée qu'un clic sur la maison ;
  - le bouton « Panier · N ».
- **Étiquette flottante** au-dessus de chaque lieu (verre, Outfit 500, 14 px). Elle a une animation de flottement de 4 px sur 2,6 s.
- **Survol d'un lieu** : une lueur radiale douce (`rgba(255,240,190,.38)` → transparent). Le curseur devient une main.
- **Indication en bas au centre** (verre) : « Clique sur une maison ou le marché pour entrer ».

**Téléphone et téléphone pliant** (même interface ; le pliant utilise son image et ses positions)
- **Barre en verre en haut** (marges 12 px) avec le nom de la boutique et le bouton panier (icône sac + nombre).
- **Étiquettes** plus petites (12 px).
- **Barre « Où veux-tu aller ? »** en bas (verre, rayon 20) : une rangée défilante de boutons (44 px) avec une pastille de la couleur d'accent de chaque lieu. Elle déclenche la même entrée.
- L'île ne défile pas : elle tient dans l'écran.

## 6. Transitions (cœur de l'expérience)

La caméra est un `transform: translate() scale()` (origine 0 0) sur le conteneur de l'île. Le point visé est `door` du lieu, centré à l'écran.

**Maison (ordinateur)**
1. **Zoom** : scale 5 centré sur la porte. Durée 1100 ms, `cubic-bezier(.65,0,.35,1)`.
2. **Porte** : une lueur en forme de porte en arche (radial `#FFF6D0` → `#FFD27A` → transparent, halo `0 0 22px 10px rgba(255,210,120,.55)`) passe de l'opacité 0 à 1 en 700 ms.
3. **Entrée** : scale 18 en 700 ms (`ease-in`). En même temps, un voile plein écran `#FFE7A8` passe de 0 à 1 en 600 ms.
4. **Intérieur** : le salon apparaît en fondu en 600–700 ms (opacité, légère échelle 1.04 → 1).

Le séquencement total est d'environ 2,6 s (zoom → porte à 1150 ms → entrée à 1900 ms → intérieur à 2600 ms).

**Marché (ordinateur)** : scale 3 en 1100 ms, puis scale 5 avec un voile `#F4F8F2` (clair, pas chaud). Le stand s'affiche à environ 1700 ms. Il n'y a pas de lueur de porte.

**Feu de camp** : même déroulé que le marché, mais avec un voile **orangé `#FFC98A`**. Il n'y a pas de lueur de porte.

**Téléphone et pliant** : mêmes étapes avec les échelles 4,5 → 15 (maisons) et 2,4 → 3,6 (marché et feu de camp).

**Sortie** : le bouton retour annule les minuteurs, ramène la caméra à scale 1 avec la même courbe, et réaffiche l'interface de l'île.

**Accessibilité du mouvement** : si `prefers-reduced-motion: reduce`, pas de zoom. On fait un simple fondu de 200 ms vers l'intérieur.

**Navigation** : l'état est reflété dans l'URL (`/?lieu=<slug>` ou `/lieu/<slug>`). Le bouton Retour du navigateur ressort de la maison, et un lien direct ouvre l'intérieur sans animation.

## 7. Intérieurs

Les décors sont fournis en composants React (SVG). Ils utilisent la lumière et des dégradés, sans contours :
- **`SalonScene`** (props `wall`, `accent`) contient :
  - une pièce en perspective : plafond, murs, lambris, parquet en perspective ;
  - une fenêtre avec rideaux et un rayon de lumière ;
  - le mobilier : un canapé avec coussins, un tableau abstrait, un tapis, une table basse, un lampadaire allumé et une grande plante ;
  - un vignettage.

  Le canapé, les rideaux, le tapis et le tableau prennent la couleur `accent`.
- **`CampfireScene`** : une plage au coucher du soleil, avec :
  - un ciel violet-orangé étoilé et un soleil bas qui se reflète sur la mer ;
  - deux bûches servant de bancs et un cercle de pierres ;
  - un feu animé (flammes qui ondulent, étincelles qui montent) et une grande lueur chaude ;
  - un vignettage.

  Sur ordinateur, le panneau produits est centré en haut (`top` 40 px, environ 500 px de large) pour laisser voir le feu. Les viewBox recadrés sont `535 0 371 804` sur téléphone et `398 0 643 804` sur pliant.
- **`StandScene`** : un auvent rayé vert d'eau, crème et rose, des poteaux en bois avec lanternes, un comptoir avec six caisses de fruits et légumes, une ardoise « Prix du jour », et l'île floue en arrière-plan.

**Ordinateur**
- Le décor couvre tout l'écran (`preserveAspectRatio="xMidYMid slice"`).
- Le **panneau en verre** est à droite (environ 540 px de large, en haut à 70 px, rayon 22). Il contient :
  - le titre (Outfit 600, 32 px) et le bouton « ← Sortir » (« ← Retour à l'île » pour le marché) ;
  - le texte d'intro (15 px) ;
  - une grille de **3 colonnes** de produits (vignette, nom, `[PRIX] €`, bouton « Ajouter » de 44 px de haut) ;
  - la ligne « Panier : N article(s) ».
- Au marché, le panneau est **centré** au-dessus du comptoir (environ 500 px).

**Téléphone**
- Le décor reste **en plein écran en arrière-plan**. Les viewBox recadrés sont :
  - téléphone : `SalonScene viewBox="300 0 416 900"` et `StandScene viewBox="350 0 371 804"` ;
  - pliant : `SalonScene viewBox="180 0 720 900"` et `StandScene viewBox="300 0 643 804"`.
- Les **produits sont au premier plan**, dans un panneau en verre dépoli :
  - de `top: 200px` jusqu'à 10 px du bas, avec des marges de 10 px et un rayon de 26 ;
  - le contenu défile verticalement, en **2 colonnes** sur téléphone et **3 colonnes** sur pliant ;
  - le panneau apparaît par un glissement vers le haut de 60 px en 550 ms.
- **Boutons en haut** (verre) : « ← L'île » à gauche, « Panier · N » à droite.
- « Notre histoire » affiche seulement le texte, sans grille produits.

## 8. Panier

Un état global côté client (Context ou Zustand), persistant dans `localStorage` (avec `try/catch`). « Ajouter » incrémente le panier et le compteur se met à jour partout. La page panier et le paiement sont **hors périmètre de cette étape**.

## 8 bis. Compte : connexion et inscription

Pages `/connexion` et `/inscription` (maquettes : `docs/mockups/connexion.dc.html` et `inscription.dc.html`). Ces deux pages suivent leur **propre style**, plus ludique, validé à part.

**Mise en page**
- Fond ciel `#DDF1F7` avec un motif de feuilles menthe, des nuages blancs ronds et deux collines vertes en bas.
- Une carte centrée (largeur max 920 px, rayon 30, bordure `3px #F0E2BF`, socle `0 12px 0 #CDB892`). Elle passe en une colonne sur téléphone (le panneau vert au-dessus du formulaire).

**Panneau vert** (dégradé `#74C55F` → `#4C9F3C`, petits points blancs)
- La pastille de marque « Évasion Insulaire » et le badge jaune `#F7C92F` « PASS ÎLE ».
- Un médaillon crème avec un dessin : île au palmier (connexion) ou tente (inscription).
- Le titre « Bon retour sur l'île ! » ou « En route vers l'aventure ! », puis le texte.
- Une bulle de **Lilou — Accueil de l'île** (personnage original).

**Formulaire** (fond `#FFFCF4`)
- Des onglets Connexion / Inscription, qui sont deux liens vers les deux pages.
- Les champs ont une icône, un fond `#FFF6E1`, une bordure `2px #EEDDB0` et un rayon de 14.
- Le mot de passe a un bouton œil pour l'afficher.
- **Connexion** : e-mail, mot de passe, « Mot de passe oublié ? », « Garder mon passeport ouvert », bouton vert « Embarquer vers mon île » (`#5BB34A`, bord bas `4px #3E8A30`).
- **Inscription** :
  - nom du villageois ;
  - **fruit porte-bonheur** à choisir parmi pêche, pomme, poire, cerise et orange (un seul choix, bouton actif en jaune) ;
  - e-mail ;
  - mot de passe avec **jauge de solidité** à 4 niveaux (Fragile, Moyen, Solide, Très solide) ;
  - confirmation du mot de passe ;
  - case « J'accepte les conditions générales de vente et la politique de confidentialité » ;
  - bouton « Créer mon passeport ».
- **Services rapides** : « Lien magique par e-mail » et « Code par SMS ».

**Règles**
- **Ne jamais utiliser de noms ou d'éléments de jeux existants** (NookLink, Tom Nook, Dodo, Marie, clochettes…). Tout est original.
- L'authentification réelle (fournisseur, sessions) est **à brancher plus tard**. Pour l'instant, les formulaires valident côté client (e-mail, 8 caractères minimum, mots de passe identiques, case acceptée) et affichent les erreurs sous les champs.
- Ajouter un bouton « Mon compte » (icône) dans la barre de l'île, à côté du panier. Il mène à `/connexion`.

## 9. Hors périmètre / à ne pas faire

- Ne pas redessiner l'île en code : on utilise les images fournies.
- Ne pas ajouter de personnages ni de vendeurs dessinés.
- Ne pas inventer de textes, prix ou noms de produits : garder les emplacements `[...]`.
- Les anciennes pistes de maquette (accueil classique, île dessinée en CSS 3D) sont abandonnées.

## 10. Maquettes de référence

`docs/mockups/site-desktop.dc.html`, `site-mobile.dc.html` et `site-pliant.dc.html` (673×841) sont les maquettes validées. Ce sont des fichiers d'un éditeur de design et ils ne s'ouvrent pas seuls dans un navigateur, mais leur code (positions, durées, styles en ligne, logique dans le `<script type="text/x-dc">`) sert de référence exacte.
