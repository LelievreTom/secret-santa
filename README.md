# 🎅 Secret Santa · Epitech

Petit site pour le Secret Santa de la promo : inscription, tirage le **lundi 14 décembre**, remise des cadeaux le **lundi 21 décembre**.

Aucune dépendance : juste Node.js (v18+).

## Lancer en local

```powershell
winget install OpenJS.NodeJS.LTS   # si Node n'est pas installé
$env:ADMIN_KEY = "un-mot-de-passe-solide"
node server.js
```

- Site : http://localhost:3000
- Admin : http://localhost:3000/admin

## Comment ça marche

1. **Inscription** : prénom, nom, mail `@epitech.eu`, idées de cadeaux. Chaque inscrit reçoit un **code secret** (`XMAS-XXXXXX`) affiché à l'écran.
2. **Tirage (lundi 14)** : sur `/admin`, bouton « Lancer le tirage ». Tout le monde forme un seul grand cercle aléatoire (personne ne se tire soi-même). Les inscriptions ferment automatiquement.
3. **Découvrir sa cible** : chacun revient sur le site, entre son mail + son code secret, et voit à qui il offre + sa wishlist.
4. **Lundi 21** : échange des cadeaux 🎁

Depuis l'admin on peut aussi retirer un inscrit (avant le tirage), annuler le tirage, et exporter la liste en CSV.

## Configuration (variables d'environnement)

| Variable       | Défaut                        | Rôle                                  |
|----------------|-------------------------------|---------------------------------------|
| `ADMIN_KEY`    | `change-moi`                  | Mot de passe de la page admin. **À changer !** |
| `PORT`         | `3000`                        | Port HTTP                             |
| `BUDGET`       | `10 €`                        | Budget affiché dans les règles        |
| `EMAIL_DOMAIN` | `epitech.eu`                  | Domaine mail autorisé                 |
| `DRAW_DATE`    | `2026-12-14T12:00:00+01:00`   | Cible du compte à rebours (tirage)    |
| `GIFT_DATE`    | `2026-12-21T12:00:00+01:00`   | Cible du compte à rebours (cadeaux)   |
| `DATA_FILE`    | `./data.json`                 | Fichier où sont stockés les inscrits  |

## Mettre en ligne

N'importe quel hébergeur Node avec un disque persistant marche (Render, Railway, Fly.io, un VPS…) : commande de démarrage `node server.js`, et pense à définir `ADMIN_KEY`.
⚠️ Les données sont dans `data.json` : sur un hébergeur sans disque persistant, elles seraient perdues à chaque redémarrage.
