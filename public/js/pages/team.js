import { html, $, $$, toast, avatar } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { pageHead, empty, chips, formDialog, field } from '../components.js';
import { navigate } from '../router.js';
import { ROLE, PRESENCE } from '../util.js';

export default async function team({ params }) {
  await useTeam(params.tid);
  const base = `/api/teams/${params.tid}`; const manage = can('members.manage');
  const [m, inv] = await Promise.all([api.get(base + '/members'), manage ? api.get(base + '/invitations') : { invitations: [] }]);
  return {
    title: 'Mon équipe',
    view: html`
      <section class="wide">
        ${pageHead('Mon équipe', `${m.members.length} membre${m.members.length > 1 ? 's' : ''}`, manage ? html`<button class="btn" id="invite">Inviter</button>` : '')}
        <ul class="grid">${m.members.map((u) => html`<li><a class="member" href="/t/${params.tid}/team/${u.id}">
          <span class="member__top">${avatar(u, 48)}<span class="member__id"><b>${u.name}</b><i>@${u.username}</i></span><span class="presence presence--${u.status}" title="${PRESENCE[u.status]}"></span></span>
          <span class="member__role muted">${u.title || ROLE[u.role]}${u.title ? ' · ' + ROLE[u.role] : ''}</span>
          ${u.specialties.length ? chips(u.specialties.slice(0, 4)) : html`<span class="muted small">Aucune spécialité</span>`}
          <span class="member__n"><b class="blue">${u.openMissions}</b> mission${u.openMissions > 1 ? 's' : ''} en cours <b class="blue">${u.openTasks}</b> tâche${u.openTasks > 1 ? 's' : ''}</span></a></li>`)}</ul>
        ${m.members.length === 1 ? empty('Vous êtes seul·e dans cette équipe', manage ? 'Invitez un prestataire avec son nom d\'utilisateur exact.' : '') : ''}
        ${inv.invitations.length ? html`<h2 class="h3 sec">Invitations en attente</h2><ul class="rows">${inv.invitations.map((i) => html`<li class="row"><span class="row__main"><b>${i.name}</b><span class="muted">@${i.username}</span></span><button class="link-btn" data-cancel="${i.id}">Annuler</button></li>`)}</ul>` : ''}
      </section>`,
    mount(root) {
      $('#invite', root)?.addEventListener('click', () => formDialog({
        title: 'Inviter dans l\'équipe', submit: 'Envoyer l\'invitation',
        body: field('Nom d\'utilisateur exact', html`<input class="input" name="username" placeholder="@nomutilisateur" autocapitalize="none" spellcheck="false" required>`, 'La personne recevra l\'invitation dans son espace et pourra l\'accepter ou la refuser.'),
        onSubmit: async ({ fd }) => { await api.post(base + '/invitations', { username: fd.get('username') }); toast('Invitation envoyée.'); navigate(location.pathname); }
      }));
      $$('[data-cancel]', root).forEach((b) => b.addEventListener('click', async () => {
        try { await api.del(`${base}/invitations/${b.dataset.cancel}`); navigate(location.pathname); } catch (ex) { toast(ex.message); }
      }));
    }
  };
}
