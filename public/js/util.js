const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(s);
const part = (v) => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join('') : v === false || v == null ? '' : esc(v));
/** Gabarit : les valeurs interpolées sont échappées, sauf raw() ou un autre html``. */
export const html = (strings, ...vals) => new Raw(strings.reduce((out, s, i) => out + s + (i < vals.length ? part(vals[i]) : ''), ''));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
/** Montant en centimes → texte. */
export const money = (cents) => (cents % 100 ? eur2 : eur).format((cents || 0) / 100);

const parse = (d) => new Date(d.length === 10 ? d + 'T12:00:00' : d.replace(' ', 'T') + (d.endsWith('Z') ? '' : 'Z'));
export const dateLabel = (d) => (d ? parse(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const dayLabel = (d) => (d ? parse(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '');
export const today = () => new Date().toISOString().slice(0, 10);
export const isLate = (d) => !!d && d < today();
export const initials = (name) => String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function avatar(u, size = 40) {
  const inner = u.avatar ? html`<img src="${u.avatar}" alt="">` : html`<span>${initials(u.name)}</span>`;
  return html`<span class="avatar" style="--s:${size}px">${inner}</span>`;
}
export const avatars = (list, size = 28) => html`<span class="avatars">${list.slice(0, 4).map((u) => html`<span title="${u.name}">${avatar(u, size)}</span>`)}${list.length > 4 ? html`<i class="avatars__more">+${list.length - 4}</i>` : ''}</span>`;

/** Texte brut → HTML sûr avec liens cliquables (https uniquement). */
export const linkify = (text) => raw(esc(text).replace(/\n/g, '<br>').replace(/(https:\/\/[^\s<]+)/g, '<a class="link" href="$1" target="_blank" rel="noopener noreferrer">$1</a>'));

export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
}

/** Image → avatar carré JPEG (data URL). */
export function imageToAvatar(file, size = 360) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error("Ce fichier n'est pas une image lisible."));
    img.src = url;
  });
}

export const STATUS = { pending: 'En attente', accepted: 'Acceptée', in_progress: 'En cours', delivered: 'Livrée', done: 'Terminée' };
export const ROLE = { owner: 'Propriétaire', admin: 'Admin', member: 'Membre' };
export const PRESENCE = { available: 'Disponible', busy: 'Occupé·e', away: 'Absent·e' };
export const PRIORITY = { high: 'Haute', normal: 'Normale', low: 'Basse' };
export const PERM_LABEL = {
  'missions.manage': 'Gérer les missions et valider les livraisons',
  'tasks.manage': 'Gérer les listes et les tâches',
  'finance.view': 'Consulter les finances',
  'finance.manage': 'Saisir les revenus et dépenses',
  'members.manage': 'Gérer les membres'
};
export const SPECIALTIES = ['Montage', 'Motion design', 'Sound design', 'VFX', 'Tournage', 'Étalonnage', 'Miniatures', 'Écriture'];
