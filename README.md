# Motio Team

Application SaaS de gestion d'équipes créatives et audiovisuelles : dashboard financier, missions, prestataires, livraisons par liens externes et to-do lists collaboratives, le tout organisé en **Teams** strictement isolées.

Stack : Node ≥ 22.13, Express 5, SQLite (`node:sqlite`), bcryptjs. Front en JavaScript natif (SPA sans build).

## Lancer

```bash
npm install
npm start            # http://localhost:3000
```

Variables : `PORT`, `DB_PATH` (défaut `data/motio-team.db`), `NODE_ENV=production` (cookies `Secure`).

## Tester l'API (isolation, permissions, finances)

```bash
DB_PATH=/tmp/test.db PORT=3111 npm start &
URL=http://localhost:3111 npm test
```

## Déploiement Render

Build : `npm install` · Start : `npm start`. **La base est un fichier SQLite** : sur Render, attachez un *Persistent Disk* et réglez `DB_PATH=/var/data/motio-team.db`, sinon les données sont perdues à chaque déploiement.

## Architecture

- `db.js` : schéma (users, teams, memberships, invitations, missions, deliveries, task_lists/tasks, finance_entries).
- `server.js` : API. Tout ce qui touche une équipe passe par `/api/teams/:tid/...` ; un middleware vérifie l'appartenance (404 sinon) et calcule les permissions, et chaque requête est filtrée par `team_id`.
- Rôles : **Owner** (tout), **Admin** (tout sauf supprimer l'équipe et changer les rôles), **Member** (permissions accordées une à une : `missions.manage`, `tasks.manage`, `finance.view`, `finance.manage`, `members.manage`).
- `public/js` : routeur, état, shell, composants, `pages/*`. `public/css/main.css` : design system (fond `#FEFDF0`, bleu `#8EA2C6` pour les données clés, orange `#FEA347` réservé aux boutons principaux).

## Hors périmètre V1

Pas d'hébergement vidéo (liens https externes uniquement), pas d'envoi d'e-mails (les invitations apparaissent dans l'espace de la personne invitée), pas de réinitialisation de mot de passe, pas de modification d'une tâche existante (suppression/recréation), pas de transfert de propriété.
