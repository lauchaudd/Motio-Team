import { html, raw, $, $$, avatar } from './util.js';
import { state, subscribe, can } from './state.js';
import { mark } from './components.js';
import { api } from './api.js';
import { setUser } from './state.js';
import { navigate } from './router.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const svg = (d) => raw(`<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
const I = {
  dashboard: svg('<path d="M4 19V10M10 19V5M16 19v-7M21 19H3"/>'),
  missions: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12l3 3 5-6"/>'),
  team: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.5-3 2.7-4.6 5.5-4.6s5 1.6 5.5 4.6"/><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.6c1.8.6 2.9 2 3.2 4.4"/>'),
  todos: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>'),
  deliveries: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 20h16"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>')
};

function navItems() {
  const id = state.team.id;
  return [
    can('finance.view') && ['dashboard', 'Dashboard', `/t/${id}/dashboard`],
    ['missions', 'Missions', `/t/${id}/missions`],
    ['team', 'Mon équipe', `/t/${id}/team`],
    ['todos', 'To-do lists', `/t/${id}/todos`],
    ['deliveries', 'Livraisons', `/t/${id}/deliveries`],
    ['settings', 'Paramètres', '/settings']
  ].filter(Boolean);
}

function sideHtml() {
  const p = location.pathname; const u = state.user;
  const items = navItems();
  return html`
    <aside class="side">
      <div class="side__top">
        <a class="brand" href="/" aria-label="Motio Team">${mark(24)}<span>Motio</span></a>
        <details class="switch">
          <summary><span>${state.team.name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></summary>
          <div class="switch__menu">
            ${state.teams.map((t) => html`<a href="/t/${t.id}" ${String(t.id) === String(state.team.id) ? raw('aria-current="true"') : ''}>${t.name}</a>`)}
            <a class="switch__all" href="/teams">Toutes les équipes${state.invites ? html`<i class="pip" title="Invitation en attente"></i>` : ''}</a>
          </div>
        </details>
      </div>
      <nav class="side__nav" aria-label="Navigation principale">
        ${items.map(([k, label, href]) => html`<a href="${href}" ${p.startsWith(href) ? raw('aria-current="page"') : ''}>${I[k]}<span>${label}</span></a>`)}
      </nav>
      ${state.user.admin ? html`<a class="side__admin" href="/admin">Administration</a>` : ''}
      <a class="side__user" href="/settings" aria-label="Mon compte">${avatar(u, 32)}<span><b>${u.name}</b><i>@${u.username}</i></span></a>
    </aside>`;
}

function topHtml() {
  const u = state.user;
  return html`
    <header class="top">
      <a class="brand" href="/" aria-label="Motio Team">${mark(26)}<span>Motio</span></a>
      <nav>
        ${u ? html`${u.admin ? html`<a href="/admin">Admin</a>` : ''}<a href="/teams">Équipes${state.invites ? html`<i class="pip" title="Invitation en attente"></i>` : ''}</a><a href="/settings">Paramètres</a>`
            : html`<a href="/auth">Se connecter</a><a class="btn btn--sm" href="/auth?mode=join">Créer un compte</a>`}
      </nav>
    </header>`;
}

export function renderShell() {
  const p = location.pathname;
  const side = !!(state.user && state.team && state.me && (p.startsWith('/t/') || p === '/settings'));
  document.body.classList.toggle('has-side', side);
  $('#shell-header').innerHTML = (side ? sideHtml() : topHtml()).s;
}

let io;
function observeReveals() {
  if (reduce.matches || !('IntersectionObserver' in window)) { $$('[data-reveal]').forEach((e) => e.classList.add('in')); return; }
  io?.disconnect();
  io = new IntersectionObserver((es) => es.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }), { threshold: 0.05 });
  $$('[data-reveal]:not(.in)').forEach((e) => io.observe(e));
}

export function initShell() {
  renderShell();
  subscribe(renderShell);
  window.addEventListener('motio:render', () => { renderShell(); observeReveals(); });
  document.addEventListener('click', (e) => { $$('.switch[open]').forEach((d) => { if (!d.contains(e.target)) d.removeAttribute('open'); }); });
}

export async function logout() {
  try { await api.post('/api/auth/logout'); } catch { /* ignore */ }
  await setUser(null); navigate('/');
}
