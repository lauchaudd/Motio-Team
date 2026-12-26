# Motio Team

Application SaaS de gestion d'équipes créatives et audiovisuelles : dashboard financier, missions, prestataires, livraisons par liens externes et to-do lists collaboratives, le tout organisé en **Teams** strictement isolées.

Stack : Node ≥ 22.13, Express 5, SQLite (`node:sqlite`), bcryptjs. Front en JavaScript natif (SPA sans build).

## Lancer

```bash
npm install
npm start            # http://localhost:3000
```

Variables : `PORT`, `DB_PATH` (défaut `data/motio-team.db`), `NODE_ENV=production` (cookies `Secure`), `ADMIN_USERNAME` (défaut `lauchaudd`), `ADMIN_INITIAL_PASSWORD`, `ADMIN_EMAIL`.

## Administration (`/admin`)

Au premier démarrage, un compte administrateur est créé pour le nom d'utilisateur `lauchaudd` (mot de passe initial défini dans `server.js`, ou via `ADMIN_INITIAL_PASSWORD`). **Le changement du mot de passe est exigé à la première connexion** : tant qu'il n'est pas fait, l'éditeur reste inaccessible.

L'éditeur permet de modifier les titres et textes de la page d'accueil, du pied de page et des pages de connexion / inscription (liste dans `content.js`). Un champ vide ou « Rétablir » rend le texte d'origine. Pour tout autre utilisateur, `/admin` et son API répondent « introuvable ».

> En production, définissez `ADMIN_INITIAL_PASSWORD` **avant** le premier déploiement et connectez-vous aussitôt pour le changer : le mot de passe par défaut est visible dans le dépôt.

## Tester l'API (isolation, permissions, finances)

```bash
DB_PATH=/tmp/test.db PORT=3111 npm start &
URL=http://localhost:3111 npm test
```

## Déploiement Render

Build : `npm install` · Start : `npm start`. **La base est un fichier SQLite** : sur Render, attachez un *Persistent Disk* et réglez `DB_PATH=/var/data/motio-team.db`, sinon les données sont perdues à chaque déploiement.

## Architecture

- `db.js` : schéma (users, teams, memberships, invitations, missions, deliveries, task_lists/tasks, finance_entries).
- `content.js` : liste des textes éditables et leurs valeurs par défaut.
- `server.js` : API. Tout ce qui touche une équipe passe par `/api/teams/:tid/...` ; un middleware vérifie l'appartenance (404 sinon) et calcule les permissions, et chaque requête est filtrée par `team_id`.
- Rôles : **Owner** (tout), **Admin** (tout sauf supprimer l'équipe et changer les rôles), **Member** (permissions accordées une à une : `missions.manage`, `tasks.manage`, `finance.view`, `finance.manage`, `members.manage`).
- `public/js` : routeur, état, shell, composants, `pages/*`. `public/css/main.css` : design system (fond `#FEFDF0`, bleu `#8EA2C6` pour les données clés, orange `#FEA347` réservé aux boutons principaux).

## Hors périmètre V1

Pas d'hébergement vidéo (liens https externes uniquement), pas d'envoi d'e-mails (les invitations apparaissent dans l'espace de la personne invitée), pas de réinitialisation de mot de passe, pas de modification d'une tâche existante (suppression/recréation), pas de transfert de propriété.
