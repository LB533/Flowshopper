# Kit — Boutique « île interactive »

Ce kit contient tout ce qu'il faut pour lancer le site dans un projet Next.js avec Claude Code.

## Contenu

```
public/images/ile-desktop.png        île en paysage (ordinateur)
public/images/ile-mobile.png         île en portrait (téléphone), marché en bas à gauche
public/images/ile-pliant.png         île presque carrée (téléphone pliant ouvert, tablette portrait)
src/data/places.ts                   les 5 lieux + positions (en %) des zones cliquables, portes, étiquettes
src/data/products.ts                 produits factices
src/components/scenes/SalonScene.tsx décor du salon (couleurs selon la maison)
src/components/scenes/StandScene.tsx décor du stand du marché
src/components/scenes/CampfireScene.tsx décor du feu de camp (Catégorie 3)
docs/SPEC.md                         spécification complète (fait foi)
docs/mockups/*.dc.html               maquettes validées (référence de code, ne s'ouvrent pas seules)
PROMPT_CLAUDE_CODE.md                le prompt à donner à Claude Code
```

## Utilisation

1. Décompresse le kit **à la racine** de ton projet Next.js. Si tu n'as pas encore de projet, crée un dossier vide et décompresse-le dedans : Claude Code initialisera Next.js.
2. Ouvre Claude Code dans ce dossier.
3. Copie-colle le contenu de `PROMPT_CLAUDE_CODE.md` comme premier message.
