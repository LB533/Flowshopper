## Accès et effacement des données personnelles

`GET /me/data` permet à un client connecté de consulter son profil, ses préférences déclarées, ses consentements actuels et ses commandes.

`DELETE /me/data` exige une confirmation explicite avec `confirmation: "DELETE_MY_DATA"`.

L'effacement supprime le Villager et ses données personnelles associées : préférences, consentements, panier, sessions du site, événements analytiques, compte et sessions d'authentification.

Les commandes, leurs lignes et les paiements sont conservés pour satisfaire les obligations comptables. La relation entre les commandes et le Villager est supprimée (`Order.villagerId` devient `NULL`).

Une `ErasureRequest` est créée pour permettre le traitement ultérieur de l'effacement côté recommandation. Le site ne contacte pas directement l'IA dans ce processus.
