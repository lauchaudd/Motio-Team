'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { FIELDS, BY_KEY } = require('./content');

const PROD = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 3000;
const SESSION_DAYS = 30;
const PERMS = ['missions.manage', 'tasks.manage', 'finance.view', 'finance.manage', 'members.manage'];
const ADMIN_USERNAME = (process.env.ADMIN_USERNAME || 'lauchaudd').toLowerCase();
// Mot de passe INITIAL du compte admin : le changement est exigé à la première connexion.
// Surchargez-le avec la variable d'environnement ADMIN_INITIAL_PASSWORD avant le premier déploiement.
const ADMIN_INITIAL_PASSWORD = process.env.ADMIN_INITIAL_PASSWORD || 'Motio-Admin#2026-ChangeMe';
const MISSION_STATUS = ['pending', 'accepted', 'in_progress', 'delivered', 'done'];

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

/* ───────── helpers ───────── */
const parseJSON = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const tags = (v) => {
  const arr = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  return [...new Set(arr.map((t) => str(t, 32)).filter(Boolean))].slice(0, 12);
};
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v, 10)) && !Number.isNaN(Date.parse(v)) ? v : null);
const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(Number.isInteger))].slice(0, 50);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fail = (res, code, message) => res.status(code).json({ error: message });
const isUnique = (e) => /UNIQUE/i.test(String(e && e.message));
const tx = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

/* ───────── headers, JSON, CSRF guard ───────── */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  next();
});
app.use(express.json({ limit: '700kb' }));
app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) return fail(res, 415, 'Requête JSON requise.');
  next();
});

/* ───────── rate limit ───────── */
const hits = new Map();
const limit = (max, windowMs) => (req, res, next) => {
  const key = req.ip + req.path; const now = Date.now();
  const rec = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (rec.length >= max) return fail(res, 429, 'Trop de tentatives. Réessayez dans quelques minutes.');
  rec.push(now); hits.set(key, rec); next();
};
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (!v.some((t) => now - t < 3600e3)) hits.delete(k);
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
}, 600e3).unref();

/* ───────── sessions ───────── */
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));
const setSession = (res, userId) => {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)').run(token, userId, Date.now() + SESSION_DAYS * 864e5);
  res.setHeader('Set-Cookie', `motio_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${PROD ? '; Secure' : ''}`);
};
app.use((req, res, next) => {
  const token = cookies(req).motio_session; req.user = null;
  if (token) {
    const row = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?').get(token, Date.now());
    if (row) { req.user = row; req.token = token; }
  }
  next();
});
const auth = (req, res, next) => (req.user ? next() : fail(res, 401, 'Veuillez vous connecter.'));

const isAdmin = (u) => !!u && u.username.toLowerCase() === ADMIN_USERNAME;
const selfUser = (u) => ({ id: u.id, email: u.email, username: u.username, name: u.name, avatar: u.avatar, admin: isAdmin(u), mustChange: isAdmin(u) && !!u.must_change });
const getUser = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const checkAvatar = (a) => /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length <= 600000;

/* ───────── auth ───────── */
app.get('/api/username/:u', limit(60, 600e3), (req, res) => {
  const u = String(req.params.u).toLowerCase();
  res.json({ available: /^[a-z0-9_.]{3,24}$/.test(u) && !db.prepare('SELECT 1 FROM users WHERE username = ?').get(u) });
});

app.post('/api/auth/register', limit(10, 3600e3), wrap(async (req, res) => {
  const email = str(req.body.email, 160).toLowerCase();
  const username = str(req.body.username, 24).toLowerCase();
  const name = str(req.body.name, 60);
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'Saisissez une adresse e-mail valide.');
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) return fail(res, 400, "Le nom d'utilisateur contient 3 à 24 caractères : lettres, chiffres, _ ou .");
  if (name.length < 2) return fail(res, 400, 'Saisissez votre nom affiché.');
  if (password.length < 10) return fail(res, 400, 'Le mot de passe doit contenir au moins 10 caractères.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return fail(res, 409, 'Un compte existe déjà avec cette adresse e-mail.');
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) return fail(res, 409, "Ce nom d'utilisateur est déjà pris.");
  const hash = await bcrypt.hash(password, 11);
  let id;
  try { id = db.prepare('INSERT INTO users (email, username, password_hash, name) VALUES (?,?,?,?)').run(email, username, hash, name).lastInsertRowid; }
  catch (e) { if (isUnique(e)) return fail(res, 409, "Ce nom d'utilisateur ou cette adresse e-mail est déjà utilisé."); throw e; }
  setSession(res, id);
  res.status(201).json({ user: selfUser(getUser(id)) });
}));

app.post('/api/auth/login', limit(15, 15 * 60e3), wrap(async (req, res) => {
  const login = str(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const u = db.prepare('SELECT * FROM users WHERE email = ? OR username = ?').get(login, login);
  const ok = u ? await bcrypt.compare(password, u.password_hash) : await bcrypt.compare(password, '$2a$11$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidi');
  if (!u || !ok) return fail(res, 401, 'Identifiants incorrects.');
  setSession(res, u.id);
  res.json({ user: selfUser(u) });
}));

app.post('/api/auth/logout', (req, res) => {
  if (req.token) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.setHeader('Set-Cookie', 'motio_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  res.json({ ok: true });
});

app.get('/api/me', (req, res) => res.json({ user: req.user ? selfUser(req.user) : null }));

app.patch('/api/me', auth, (req, res) => {
  const b = req.body; const u = req.user;
  const name = b.name !== undefined ? str(b.name, 60) : u.name;
  if (name.length < 2) return fail(res, 400, 'Saisissez votre nom affiché.');
  let avatar = u.avatar;
  if (b.avatar === null) avatar = null;
  else if (typeof b.avatar === 'string') {
    if (!checkAvatar(b.avatar)) return fail(res, 400, 'Utilisez une image PNG, JPG ou WebP de moins de 400 Ko.');
    avatar = b.avatar;
  }
  db.prepare('UPDATE users SET name = ?, avatar = ? WHERE id = ?').run(name, avatar, u.id);
  res.json({ user: selfUser(getUser(u.id)) });
});

app.post('/api/me/password', auth, limit(10, 3600e3), wrap(async (req, res) => {
  const { current, next } = req.body;
  if (typeof next !== 'string' || next.length < 10) return fail(res, 400, 'Le nouveau mot de passe doit contenir au moins 10 caractères.');
  if (!(await bcrypt.compare(String(current || ''), req.user.password_hash))) return fail(res, 403, 'Le mot de passe actuel est incorrect.');
  if (next === ADMIN_INITIAL_PASSWORD) return fail(res, 400, 'Choisissez un mot de passe différent du mot de passe initial.');
  db.prepare('UPDATE users SET password_hash = ?, must_change = 0 WHERE id = ?').run(await bcrypt.hash(next, 11), req.user.id);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(req.user.id, req.token);
  res.json({ ok: true });
}));


/* ───────── contenu du site + administration ───────── */
const contentMap = () => {
  const rows = Object.fromEntries(db.prepare('SELECT key, value FROM site_content').all().map((r) => [r.key, r.value]));
  return Object.fromEntries(FIELDS.map((x) => [x.key, rows[x.key] ?? x.def]));
};
app.get('/api/content', (req, res) => { res.setHeader('Cache-Control', 'no-cache'); res.json({ content: contentMap() }); });

// L'espace admin n'existe (404) que pour le compte administrateur, et seulement une fois le mot de passe initial changé.
const adminOnly = (req, res, next) => {
  if (!isAdmin(req.user)) return fail(res, 404, 'Ressource introuvable.');
  if (req.user.must_change) return res.status(403).json({ error: 'Changez d\'abord votre mot de passe initial.', code: 'must_change' });
  next();
};
app.get('/api/admin/content', auth, adminOnly, (req, res) => {
  const cur = contentMap();
  res.json({ fields: FIELDS.map((x) => ({ key: x.key, section: x.section, label: x.label, long: x.long, max: x.max, def: x.def, value: cur[x.key] })) });
});
app.put('/api/admin/content', auth, adminOnly, (req, res) => {
  const values = req.body && typeof req.body.values === 'object' && req.body.values ? req.body.values : null;
  if (!values) return fail(res, 400, 'Aucune modification reçue.');
  const up = db.prepare("INSERT INTO site_content (key, value, updated_at) VALUES (?,?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at");
  const del = db.prepare('DELETE FROM site_content WHERE key = ?');
  tx(() => {
    for (const [key, raw] of Object.entries(values)) {
      const f = BY_KEY[key];
      if (!f || typeof raw !== 'string') continue;
      const v = raw.trim().slice(0, f.max);
      if (!v || v === f.def) del.run(key); else up.run(key, v);
    }
  });
  res.json({ ok: true });
});

// Création du compte admin au démarrage s'il n'existe pas encore.
(() => {
  if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(ADMIN_USERNAME)) return;
  const hash = bcrypt.hashSync(ADMIN_INITIAL_PASSWORD, 11);
  const email = (process.env.ADMIN_EMAIL || `${ADMIN_USERNAME}@motio.team`).toLowerCase();
  try { db.prepare('INSERT INTO users (email, username, password_hash, name, must_change) VALUES (?,?,?,?,1)').run(email, ADMIN_USERNAME, hash, 'Administrateur'); console.log(`Compte admin « ${ADMIN_USERNAME} » créé : changement du mot de passe exigé à la première connexion.`); }
  catch (e) { console.error('Création du compte admin impossible :', e.message); }
})();

/* ───────── teams & invitations (niveau compte) ───────── */
app.get('/api/teams', auth, (req, res) => {
  res.json({ teams: db.prepare(`SELECT t.id, t.name, m.role, (SELECT COUNT(*) FROM memberships WHERE team_id = t.id) AS members
    FROM memberships m JOIN teams t ON t.id = m.team_id WHERE m.user_id = ? ORDER BY t.name COLLATE NOCASE`).all(req.user.id) });
});

app.post('/api/teams', auth, limit(20, 3600e3), (req, res) => {
  const name = str(req.body.name, 60);
  if (name.length < 2) return fail(res, 400, "Donnez un nom à votre équipe (2 caractères minimum).");
  if (db.prepare('SELECT COUNT(*) AS n FROM teams WHERE owner_id = ?').get(req.user.id).n >= 10) return fail(res, 400, 'Vous avez atteint la limite de 10 équipes créées.');
  const id = tx(() => {
    const tid = db.prepare('INSERT INTO teams (name, owner_id) VALUES (?,?)').run(name, req.user.id).lastInsertRowid;
    db.prepare("INSERT INTO memberships (team_id, user_id, role) VALUES (?,?,'owner')").run(tid, req.user.id);
    return tid;
  });
  res.status(201).json({ id });
});

app.get('/api/invitations', auth, (req, res) => {
  res.json({ invitations: db.prepare(`SELECT i.id, i.created_at AS createdAt, t.id AS teamId, t.name AS team, u.name AS inviter, u.username AS inviterUsername
    FROM invitations i JOIN teams t ON t.id = i.team_id JOIN users u ON u.id = i.inviter_id
    WHERE i.invitee_id = ? AND i.status = 'pending' ORDER BY i.id DESC`).all(req.user.id) });
});

app.post('/api/invitations/:id/:action', auth, (req, res) => {
  const inv = db.prepare("SELECT * FROM invitations WHERE id = ? AND invitee_id = ? AND status = 'pending'").get(Number(req.params.id), req.user.id);
  if (!inv) return fail(res, 404, 'Invitation introuvable ou déjà traitée.');
  if (req.params.action === 'accept') {
    tx(() => {
      db.prepare("INSERT OR IGNORE INTO memberships (team_id, user_id, role) VALUES (?,?,'member')").run(inv.team_id, req.user.id);
      db.prepare("UPDATE invitations SET status = 'accepted' WHERE id = ?").run(inv.id);
    });
    return res.json({ ok: true, teamId: inv.team_id });
  }
  if (req.params.action === 'decline') {
    db.prepare("UPDATE invitations SET status = 'declined' WHERE id = ?").run(inv.id);
    return res.json({ ok: true });
  }
  fail(res, 400, 'Action inconnue.');
});

/* ───────── périmètre d'une Team : isolation stricte ───────── */
const T = express.Router({ mergeParams: true });
const permsOf = (m) => (m.role === 'owner' || m.role === 'admin' ? PERMS : parseJSON(m.permissions, []).filter((p) => PERMS.includes(p)));
T.use((req, res, next) => {
  const tid = Number(req.params.tid);
  const m = Number.isInteger(tid) ? db.prepare('SELECT * FROM memberships WHERE team_id = ? AND user_id = ?').get(tid, req.user.id) : null;
  if (!m) return fail(res, 404, 'Équipe introuvable.');
  req.tid = tid; req.mem = m; req.perms = permsOf(m);
  next();
});
const need = (perm) => (req, res, next) => (req.perms.includes(perm) ? next() : fail(res, 403, "Vous n'avez pas la permission d'effectuer cette action."));
const isMember = (tid, uid) => !!db.prepare('SELECT 1 FROM memberships WHERE team_id = ? AND user_id = ?').get(tid, uid);
const onlyMembers = (tid, list) => ids(list).filter((u) => isMember(tid, u));

const MEMBER_SQL = `SELECT u.id, u.name, u.username, u.avatar, m.role, m.title, m.specialties, m.status, m.permissions, m.joined_at AS joinedAt,
  (SELECT COUNT(*) FROM mission_assignees a JOIN missions x ON x.id = a.mission_id WHERE a.user_id = u.id AND x.team_id = m.team_id AND x.status != 'done') AS openMissions,
  (SELECT COUNT(*) FROM task_assignees ta JOIN tasks k ON k.id = ta.task_id WHERE ta.user_id = u.id AND k.team_id = m.team_id AND k.done = 0) AS openTasks
  FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.team_id = ?`;
const memberOut = (r) => ({ id: r.id, name: r.name, username: r.username, avatar: r.avatar, role: r.role, title: r.title, specialties: parseJSON(r.specialties, []), status: r.status, perms: permsOf(r), joinedAt: r.joinedAt, openMissions: r.openMissions, openTasks: r.openTasks });

T.get('/', (req, res) => {
  const t = db.prepare('SELECT id, name, owner_id FROM teams WHERE id = ?').get(req.tid);
  res.json({ team: { id: t.id, name: t.name, ownerId: t.owner_id }, me: { id: req.user.id, role: req.mem.role, perms: req.perms } });
});
T.patch('/', need('members.manage'), (req, res) => {
  const name = str(req.body.name, 60);
  if (name.length < 2) return fail(res, 400, "Donnez un nom à votre équipe (2 caractères minimum).");
  db.prepare('UPDATE teams SET name = ? WHERE id = ?').run(name, req.tid);
  res.json({ ok: true });
});
T.delete('/', (req, res) => {
  if (req.mem.role !== 'owner') return fail(res, 403, "Seul le propriétaire peut supprimer l'équipe.");
  db.prepare('DELETE FROM teams WHERE id = ?').run(req.tid);
  res.json({ ok: true });
});

/* ── membres ── */
T.get('/members', (req, res) => res.json({ members: db.prepare(MEMBER_SQL + " ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.name COLLATE NOCASE").all(req.tid).map(memberOut) }));

T.get('/members/:uid', (req, res) => {
  const r = db.prepare(MEMBER_SQL + ' AND u.id = ?').get(req.tid, Number(req.params.uid));
  if (!r) return fail(res, 404, 'Membre introuvable.');
  const missions = db.prepare(`SELECT x.id, x.title, x.status, x.deadline, x.created_at AS createdAt, x.done_at AS doneAt FROM missions x
    JOIN mission_assignees a ON a.mission_id = x.id WHERE x.team_id = ? AND a.user_id = ? ORDER BY x.id DESC LIMIT 100`).all(req.tid, r.id);
  res.json({ member: memberOut(r), current: missions.filter((m) => m.status !== 'done'), history: missions.filter((m) => m.status === 'done') });
});

T.patch('/members/:uid', (req, res) => {
  const uid = Number(req.params.uid); const b = req.body;
  const target = db.prepare('SELECT * FROM memberships WHERE team_id = ? AND user_id = ?').get(req.tid, uid);
  if (!target) return fail(res, 404, 'Membre introuvable.');
  const self = uid === req.user.id; const owner = req.mem.role === 'owner';
  const canManage = req.perms.includes('members.manage') && target.role !== 'owner' && (owner || target.role === 'member');
  if (!self && !canManage) return fail(res, 403, "Vous n'avez pas la permission de modifier ce membre.");
  let role = target.role; let permissions = target.permissions;
  if (b.role !== undefined) {
    if (!owner || target.role === 'owner' || !['admin', 'member'].includes(b.role)) return fail(res, 403, 'Seul le propriétaire peut changer les rôles.');
    role = b.role;
  }
  if (b.permissions !== undefined) {
    if (!canManage) return fail(res, 403, "Vous n'avez pas la permission de modifier les accès.");
    permissions = JSON.stringify((Array.isArray(b.permissions) ? b.permissions : []).filter((p) => PERMS.includes(p)));
  }
  const status = ['available', 'busy', 'away'].includes(b.status) ? b.status : target.status;
  db.prepare('UPDATE memberships SET role = ?, permissions = ?, title = ?, specialties = ?, status = ? WHERE id = ?').run(
    role, permissions, b.title !== undefined ? str(b.title, 60) : target.title,
    b.specialties !== undefined ? JSON.stringify(tags(b.specialties)) : target.specialties, status, target.id);
  res.json({ ok: true });
});

T.delete('/members/:uid', (req, res) => {
  const uid = Number(req.params.uid);
  const target = db.prepare('SELECT * FROM memberships WHERE team_id = ? AND user_id = ?').get(req.tid, uid);
  if (!target) return fail(res, 404, 'Membre introuvable.');
  if (target.role === 'owner') return fail(res, 400, "Le propriétaire ne peut pas quitter l'équipe : supprimez-la ou transférez-la d'abord.");
  const canManage = req.perms.includes('members.manage') && (req.mem.role === 'owner' || target.role === 'member');
  if (uid !== req.user.id && !canManage) return fail(res, 403, "Vous n'avez pas la permission de retirer ce membre.");
  tx(() => {
    db.prepare('DELETE FROM mission_assignees WHERE user_id = ? AND mission_id IN (SELECT id FROM missions WHERE team_id = ?)').run(uid, req.tid);
    db.prepare('DELETE FROM task_assignees WHERE user_id = ? AND task_id IN (SELECT id FROM tasks WHERE team_id = ?)').run(uid, req.tid);
    db.prepare('DELETE FROM memberships WHERE id = ?').run(target.id);
  });
  res.json({ ok: true });
});

/* ── invitations d'équipe ── */
T.get('/invitations', need('members.manage'), (req, res) => {
  res.json({ invitations: db.prepare(`SELECT i.id, i.created_at AS createdAt, u.name, u.username, u.avatar FROM invitations i JOIN users u ON u.id = i.invitee_id
    WHERE i.team_id = ? AND i.status = 'pending' ORDER BY i.id DESC`).all(req.tid) });
});
T.post('/invitations', need('members.manage'), limit(40, 3600e3), (req, res) => {
  const username = str(req.body.username, 24).toLowerCase().replace(/^@/, '');
  const u = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (!u) return fail(res, 404, "Aucun utilisateur ne porte ce nom d'utilisateur. Vérifiez l'orthographe exacte.");
  if (isMember(req.tid, u.id)) return fail(res, 409, 'Cette personne fait déjà partie de l’équipe.');
  try { db.prepare('INSERT INTO invitations (team_id, inviter_id, invitee_id) VALUES (?,?,?)').run(req.tid, req.user.id, u.id); }
  catch (e) { if (isUnique(e)) return fail(res, 409, 'Une invitation est déjà en attente pour cette personne.'); throw e; }
  res.status(201).json({ ok: true });
});
T.delete('/invitations/:id', need('members.manage'), (req, res) => {
  db.prepare("DELETE FROM invitations WHERE id = ? AND team_id = ? AND status = 'pending'").run(Number(req.params.id), req.tid);
  res.json({ ok: true });
});

/* ── missions ── */
const assigneesOf = db.prepare('SELECT u.id, u.name, u.username, u.avatar FROM mission_assignees a JOIN users u ON u.id = a.user_id WHERE a.mission_id = ? ORDER BY u.name COLLATE NOCASE');
const missionOut = (m) => ({
  id: m.id, title: m.title, description: m.description, refs: m.refs, deadline: m.deadline, status: m.status,
  createdAt: m.created_at, assignees: assigneesOf.all(m.id),
  deliveries: db.prepare('SELECT COUNT(*) AS n FROM deliveries WHERE mission_id = ?').get(m.id).n
});
const getMission = (req) => {
  const m = db.prepare('SELECT * FROM missions WHERE id = ? AND team_id = ?').get(Number(req.params.id), req.tid);
  if (!m) return null;
  if (!req.perms.includes('missions.manage') && !db.prepare('SELECT 1 FROM mission_assignees WHERE mission_id = ? AND user_id = ?').get(m.id, req.user.id)) return null;
  return m;
};
const isAssignee = (mid, uid) => !!db.prepare('SELECT 1 FROM mission_assignees WHERE mission_id = ? AND user_id = ?').get(mid, uid);
const setAssignees = (mid, list) => {
  db.prepare('DELETE FROM mission_assignees WHERE mission_id = ?').run(mid);
  list.forEach((u) => db.prepare('INSERT INTO mission_assignees (mission_id, user_id) VALUES (?,?)').run(mid, u));
};

T.get('/missions', (req, res) => {
  const all = req.perms.includes('missions.manage');
  const rows = all
    ? db.prepare('SELECT * FROM missions WHERE team_id = ? ORDER BY id DESC LIMIT 300').all(req.tid)
    : db.prepare('SELECT x.* FROM missions x JOIN mission_assignees a ON a.mission_id = x.id WHERE x.team_id = ? AND a.user_id = ? ORDER BY x.id DESC LIMIT 300').all(req.tid, req.user.id);
  res.json({ missions: rows.map(missionOut) });
});

T.post('/missions', need('missions.manage'), (req, res) => {
  const b = req.body; const title = str(b.title, 100);
  if (title.length < 3) return fail(res, 400, 'Donnez un titre à la mission (3 caractères minimum).');
  if (b.deadline && !date(b.deadline)) return fail(res, 400, "L'échéance n'est pas une date valide.");
  const id = tx(() => {
    const mid = db.prepare('INSERT INTO missions (team_id, title, description, refs, deadline, created_by) VALUES (?,?,?,?,?,?)')
      .run(req.tid, title, str(b.description, 3000), str(b.refs, 3000), date(b.deadline), req.user.id).lastInsertRowid;
    setAssignees(mid, onlyMembers(req.tid, b.assignees));
    return mid;
  });
  res.status(201).json({ id });
});

T.get('/missions/:id', (req, res) => {
  const m = getMission(req);
  if (!m) return fail(res, 404, 'Mission introuvable.');
  const deliveries = db.prepare(`SELECT d.id, d.url, d.note, d.status, d.feedback, d.created_at AS createdAt, u.id AS userId, u.name AS author
    FROM deliveries d JOIN users u ON u.id = d.user_id WHERE d.mission_id = ? ORDER BY d.id DESC`).all(m.id);
  res.json({ mission: missionOut(m), deliveries, mine: isAssignee(m.id, req.user.id) });
});

T.patch('/missions/:id', need('missions.manage'), (req, res) => {
  const m = getMission(req);
  if (!m) return fail(res, 404, 'Mission introuvable.');
  const b = req.body;
  if (b.deadline && !date(b.deadline)) return fail(res, 400, "L'échéance n'est pas une date valide.");
  const title = b.title !== undefined ? str(b.title, 100) : m.title;
  if (title.length < 3) return fail(res, 400, 'Donnez un titre à la mission (3 caractères minimum).');
  const status = MISSION_STATUS.includes(b.status) ? b.status : m.status;
  tx(() => {
    db.prepare('UPDATE missions SET title = ?, description = ?, refs = ?, deadline = ?, status = ?, done_at = ? WHERE id = ?').run(
      title, b.description !== undefined ? str(b.description, 3000) : m.description, b.refs !== undefined ? str(b.refs, 3000) : m.refs,
      b.deadline !== undefined ? date(b.deadline) : m.deadline, status, status === 'done' ? (m.done_at || new Date().toISOString()) : null, m.id);
    if (b.assignees !== undefined) setAssignees(m.id, onlyMembers(req.tid, b.assignees));
  });
  res.json({ ok: true });
});

T.delete('/missions/:id', need('missions.manage'), (req, res) => {
  const m = getMission(req);
  if (!m) return fail(res, 404, 'Mission introuvable.');
  db.prepare('DELETE FROM missions WHERE id = ?').run(m.id);
  res.json({ ok: true });
});

T.post('/missions/:id/action', (req, res) => {
  const m = getMission(req);
  if (!m) return fail(res, 404, 'Mission introuvable.');
  const mine = isAssignee(m.id, req.user.id); const mgr = req.perms.includes('missions.manage');
  const a = req.body.action; let next = null;
  if (a === 'accept' && mine && m.status === 'pending') next = 'accepted';
  else if (a === 'start' && (mine || mgr) && m.status === 'accepted') next = 'in_progress';
  else if (a === 'complete' && mgr && m.status !== 'done') next = 'done';
  if (!next) return fail(res, 400, "Cette action n'est pas possible à ce stade de la mission.");
  db.prepare('UPDATE missions SET status = ?, done_at = ? WHERE id = ?').run(next, next === 'done' ? new Date().toISOString() : null, m.id);
  res.json({ ok: true, status: next });
});

/* ── livraisons (liens externes uniquement) ── */
const deliveryLink = (v) => {
  const s = str(v, 500);
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
};
T.post('/missions/:id/deliveries', (req, res) => {
  const m = getMission(req);
  if (!m) return fail(res, 404, 'Mission introuvable.');
  if (!isAssignee(m.id, req.user.id)) return fail(res, 403, 'Seuls les prestataires assignés peuvent envoyer une livraison.');
  if (!['accepted', 'in_progress'].includes(m.status)) return fail(res, 400, m.status === 'pending' ? "Acceptez d'abord la mission." : "Cette mission n'accepte plus de livraison.");
  const url = deliveryLink(req.body.url);
  if (!url) return fail(res, 400, 'Collez un lien sécurisé (https://…) vers votre fichier : Google Drive, SwissTransfer, etc.');
  tx(() => {
    db.prepare('INSERT INTO deliveries (mission_id, user_id, url, note) VALUES (?,?,?,?)').run(m.id, req.user.id, url, str(req.body.note, 800));
    db.prepare("UPDATE missions SET status = 'delivered' WHERE id = ?").run(m.id);
  });
  res.status(201).json({ ok: true });
});

T.post('/deliveries/:did/review', need('missions.manage'), (req, res) => {
  const d = db.prepare('SELECT d.* FROM deliveries d JOIN missions x ON x.id = d.mission_id WHERE d.id = ? AND x.team_id = ?').get(Number(req.params.did), req.tid);
  if (!d) return fail(res, 404, 'Livraison introuvable.');
  const feedback = str(req.body.feedback, 800);
  if (req.body.action === 'approve') {
    tx(() => {
      db.prepare("UPDATE deliveries SET status = 'approved', feedback = ? WHERE id = ?").run(feedback, d.id);
      db.prepare("UPDATE missions SET status = 'done', done_at = ? WHERE id = ?").run(new Date().toISOString(), d.mission_id);
    });
  } else if (req.body.action === 'request_changes') {
    if (feedback.length < 3) return fail(res, 400, 'Précisez les modifications demandées.');
    tx(() => {
      db.prepare("UPDATE deliveries SET status = 'changes_requested', feedback = ? WHERE id = ?").run(feedback, d.id);
      db.prepare("UPDATE missions SET status = 'in_progress', done_at = NULL WHERE id = ?").run(d.mission_id);
    });
  } else return fail(res, 400, 'Action inconnue.');
  res.json({ ok: true });
});

T.get('/deliveries', (req, res) => {
  const mgr = req.perms.includes('missions.manage');
  const rows = db.prepare(`SELECT d.id, d.url, d.note, d.status, d.feedback, d.created_at AS createdAt, x.id AS missionId, x.title AS mission, u.id AS userId, u.name AS author, u.avatar
    FROM deliveries d JOIN missions x ON x.id = d.mission_id JOIN users u ON u.id = d.user_id
    WHERE x.team_id = ? ${mgr ? '' : 'AND EXISTS (SELECT 1 FROM mission_assignees a WHERE a.mission_id = x.id AND a.user_id = ?)'} ORDER BY d.id DESC LIMIT 200`)
    .all(...(mgr ? [req.tid] : [req.tid, req.user.id]));
  res.json({ deliveries: rows });
});

/* ── to-do lists ── */
T.get('/lists', (req, res) => {
  const mgr = req.perms.includes('tasks.manage');
  const lists = db.prepare('SELECT id, name FROM task_lists WHERE team_id = ? ORDER BY id').all(req.tid);
  const taskRows = db.prepare('SELECT * FROM tasks WHERE team_id = ? ORDER BY done, CASE priority WHEN \'high\' THEN 0 WHEN \'normal\' THEN 1 ELSE 2 END, COALESCE(due, \'9999\'), id').all(req.tid);
  const asg = db.prepare('SELECT ta.task_id, u.id, u.name, u.avatar FROM task_assignees ta JOIN users u ON u.id = ta.user_id JOIN tasks k ON k.id = ta.task_id WHERE k.team_id = ?').all(req.tid);
  const tasks = taskRows.map((k) => ({ id: k.id, listId: k.list_id, title: k.title, priority: k.priority, due: k.due, done: !!k.done, assignees: asg.filter((a) => a.task_id === k.id).map(({ id, name, avatar }) => ({ id, name, avatar })) }))
    .filter((k) => mgr || k.assignees.some((a) => a.id === req.user.id));
  res.json({ lists: lists.map((l) => ({ ...l, tasks: tasks.filter((k) => k.listId === l.id) })).filter((l) => mgr || l.tasks.length) });
});
T.post('/lists', need('tasks.manage'), (req, res) => {
  const name = str(req.body.name, 60);
  if (name.length < 2) return fail(res, 400, 'Donnez un nom à la liste.');
  res.status(201).json({ id: db.prepare('INSERT INTO task_lists (team_id, name) VALUES (?,?)').run(req.tid, name).lastInsertRowid });
});
T.patch('/lists/:id', need('tasks.manage'), (req, res) => {
  const name = str(req.body.name, 60);
  if (name.length < 2) return fail(res, 400, 'Donnez un nom à la liste.');
  db.prepare('UPDATE task_lists SET name = ? WHERE id = ? AND team_id = ?').run(name, Number(req.params.id), req.tid);
  res.json({ ok: true });
});
T.delete('/lists/:id', need('tasks.manage'), (req, res) => {
  db.prepare('DELETE FROM task_lists WHERE id = ? AND team_id = ?').run(Number(req.params.id), req.tid);
  res.json({ ok: true });
});
T.post('/lists/:id/tasks', need('tasks.manage'), (req, res) => {
  const list = db.prepare('SELECT id FROM task_lists WHERE id = ? AND team_id = ?').get(Number(req.params.id), req.tid);
  if (!list) return fail(res, 404, 'Liste introuvable.');
  const title = str(req.body.title, 140);
  if (title.length < 2) return fail(res, 400, 'Décrivez la tâche.');
  if (req.body.due && !date(req.body.due)) return fail(res, 400, "L'échéance n'est pas une date valide.");
  const priority = ['low', 'normal', 'high'].includes(req.body.priority) ? req.body.priority : 'normal';
  const id = tx(() => {
    const tid = db.prepare('INSERT INTO tasks (list_id, team_id, title, priority, due) VALUES (?,?,?,?,?)').run(list.id, req.tid, title, priority, date(req.body.due)).lastInsertRowid;
    onlyMembers(req.tid, req.body.assignees).forEach((u) => db.prepare('INSERT INTO task_assignees (task_id, user_id) VALUES (?,?)').run(tid, u));
    return tid;
  });
  res.status(201).json({ id });
});
T.patch('/tasks/:id', (req, res) => {
  const k = db.prepare('SELECT * FROM tasks WHERE id = ? AND team_id = ?').get(Number(req.params.id), req.tid);
  if (!k) return fail(res, 404, 'Tâche introuvable.');
  const mgr = req.perms.includes('tasks.manage');
  const mine = !!db.prepare('SELECT 1 FROM task_assignees WHERE task_id = ? AND user_id = ?').get(k.id, req.user.id);
  if (!mgr && !mine) return fail(res, 403, "Cette tâche ne vous est pas attribuée.");
  const b = req.body;
  if (b.done !== undefined) db.prepare('UPDATE tasks SET done = ? WHERE id = ?').run(b.done ? 1 : 0, k.id);
  if (mgr) {
    const title = b.title !== undefined ? str(b.title, 140) : k.title;
    if (title.length < 2) return fail(res, 400, 'Décrivez la tâche.');
    tx(() => {
      db.prepare('UPDATE tasks SET title = ?, priority = ?, due = ? WHERE id = ?').run(title, ['low', 'normal', 'high'].includes(b.priority) ? b.priority : k.priority, b.due !== undefined ? date(b.due) : k.due, k.id);
      if (b.assignees !== undefined) {
        db.prepare('DELETE FROM task_assignees WHERE task_id = ?').run(k.id);
        onlyMembers(req.tid, b.assignees).forEach((u) => db.prepare('INSERT INTO task_assignees (task_id, user_id) VALUES (?,?)').run(k.id, u));
      }
    });
  }
  res.json({ ok: true });
});
T.delete('/tasks/:id', need('tasks.manage'), (req, res) => {
  db.prepare('DELETE FROM tasks WHERE id = ? AND team_id = ?').run(Number(req.params.id), req.tid);
  res.json({ ok: true });
});

/* ── finances ── */
const cents = (v) => { const n = Math.round(Number(String(v).replace(',', '.')) * 100); return Number.isFinite(n) && n >= 0 && n <= 1e10 ? n : null; };
const iso = (d) => d.toISOString().slice(0, 10);
T.get('/finance/summary', need('finance.view'), (req, res) => {
  const rows = db.prepare('SELECT * FROM finance_entries WHERE team_id = ?').all(req.tid);
  const inc = rows.filter((r) => r.kind === 'income'); const exp = rows.filter((r) => r.kind === 'expense');
  const sum = (a) => a.reduce((n, r) => n + r.amount_cents, 0);
  const revenue = sum(inc);
  const now = new Date(); const months = []; const weeks = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); const key = iso(d).slice(0, 7);
    months.push({ key, label: d.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' }).replace('.', ''), income: sum(inc.filter((r) => r.entry_date.startsWith(key))), expense: sum(exp.filter((r) => r.entry_date.startsWith(key))) });
  }
  const dow = (now.getUTCDay() + 6) % 7; const monday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - dow);
  for (let i = 7; i >= 0; i--) {
    const s = new Date(monday - i * 7 * 864e5); const e = new Date(+s + 6 * 864e5); const a = iso(s); const b = iso(e);
    weeks.push({ key: a, label: s.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', ''), income: sum(inc.filter((r) => r.entry_date >= a && r.entry_date <= b)), expense: sum(exp.filter((r) => r.entry_date >= a && r.entry_date <= b)) });
  }
  res.json({
    revenue, collected: sum(inc.filter((r) => r.status === 'paid')), pending: sum(inc.filter((r) => r.status === 'pending')),
    expenses: sum(exp), providerExpenses: sum(exp.filter((r) => r.provider_id)), result: revenue - sum(exp),
    sold: inc.length, average: inc.length ? Math.round(revenue / inc.length) : 0, months, weeks
  });
});
T.get('/finance/entries', need('finance.view'), (req, res) => {
  res.json({ entries: db.prepare(`SELECT f.id, f.kind, f.label, f.amount_cents AS amount, f.status, f.entry_date AS date, x.id AS missionId, x.title AS mission, u.name AS provider
    FROM finance_entries f LEFT JOIN missions x ON x.id = f.mission_id LEFT JOIN users u ON u.id = f.provider_id
    WHERE f.team_id = ? ORDER BY f.entry_date DESC, f.id DESC LIMIT 200`).all(req.tid) });
});
T.post('/finance/entries', need('finance.manage'), (req, res) => {
  const b = req.body; const label = str(b.label, 100); const amount = cents(b.amount);
  if (!['income', 'expense'].includes(b.kind)) return fail(res, 400, 'Choisissez un revenu ou une dépense.');
  if (label.length < 2) return fail(res, 400, 'Ajoutez un libellé.');
  if (amount === null) return fail(res, 400, 'Saisissez un montant valide.');
  const d = date(b.date) || iso(new Date());
  const mid = b.missionId ? db.prepare('SELECT id FROM missions WHERE id = ? AND team_id = ?').get(Number(b.missionId), req.tid) : null;
  if (b.missionId && !mid) return fail(res, 400, 'Mission inconnue.');
  const prov = b.providerId && b.kind === 'expense' ? Number(b.providerId) : null;
  if (prov && !isMember(req.tid, prov)) return fail(res, 400, 'Prestataire inconnu.');
  db.prepare('INSERT INTO finance_entries (team_id, kind, label, amount_cents, status, entry_date, mission_id, provider_id) VALUES (?,?,?,?,?,?,?,?)')
    .run(req.tid, b.kind, label, amount, b.status === 'pending' ? 'pending' : 'paid', d, mid ? mid.id : null, prov);
  res.status(201).json({ ok: true });
});
T.delete('/finance/entries/:id', need('finance.manage'), (req, res) => {
  db.prepare('DELETE FROM finance_entries WHERE id = ? AND team_id = ?').run(Number(req.params.id), req.tid);
  res.json({ ok: true });
});

app.use('/api/teams/:tid', auth, T);
app.use('/api', (req, res) => fail(res, 404, 'Ressource introuvable.'));

/* ───────── statique + SPA ───────── */
const pub = path.join(__dirname, 'public');
app.use(express.static(pub, { maxAge: PROD ? '1h' : 0, setHeaders: (res, p) => { if (/\.woff2$/.test(p)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
app.use((req, res) => res.sendFile(path.join(pub, 'index.html')));

app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return next(err);
  fail(res, err.type === 'entity.too.large' ? 413 : 500, err.type === 'entity.too.large' ? 'Ce fichier est trop volumineux.' : 'Une erreur est survenue.');
});

app.listen(PORT, () => console.log(`Motio Team : http://localhost:${PORT}`));
