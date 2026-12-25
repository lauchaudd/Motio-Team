import { api } from './api.js';

export const state = { user: null, teams: [], invites: 0, team: null, me: null };
const subs = new Set();
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const emit = () => subs.forEach((f) => f(state));

export async function refreshAccount() {
  if (!state.user) { state.teams = []; state.invites = 0; return emit(); }
  const [t, i] = await Promise.all([api.get('/api/teams'), api.get('/api/invitations')]);
  state.teams = t.teams; state.invites = i.invitations.length; emit();
}
export async function boot() {
  state.user = (await api.get('/api/me')).user;
  await refreshAccount();
}
export function setUser(u) { state.user = u; state.team = null; state.me = null; if (!u) localStorage.removeItem('motio_team'); return refreshAccount(); }

/** Charge la Team courante (et valide l'appartenance côté serveur). */
export async function useTeam(id) {
  if (state.team && String(state.team.id) === String(id) && state.me) return state;
  let r;
  try { r = await api.get(`/api/teams/${id}`); } catch (e) { state.team = null; state.me = null; emit(); throw e; }
  state.team = r.team; state.me = r.me;
  localStorage.setItem('motio_team', String(id));
  emit();
  return state;
}
export const can = (perm) => !!state.me && state.me.perms.includes(perm);
export const lastTeam = () => {
  const id = localStorage.getItem('motio_team');
  return state.teams.find((t) => String(t.id) === id) || (state.teams.length === 1 ? state.teams[0] : null);
};
/** Page d'accueil d'une Team selon les droits. */
export const teamHome = (id) => `/t/${id}/${state.me && can('finance.view') && String(state.team?.id) === String(id) ? 'dashboard' : 'missions'}`;
