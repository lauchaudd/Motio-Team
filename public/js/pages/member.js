import { html, raw, $, $$, toast, avatar, dateLabel, dayLabel, SPECIALTIES, PERM_LABEL, ROLE, PRESENCE } from '../util.js';
import { api } from '../api.js';
import { state, useTeam, can } from '../state.js';
import { back, chips, empty, tag, formDialog, field, confirmDialog, optionList } from '../components.js';
import { navigate } from '../router.js';

export default async function member({ params }) {
  await useTeam(params.tid);
  const base = `/api/teams/${params.tid}`;
  const r = await api.get(`${base}/members/${params.uid}`);
  const u = r.member; const self = u.id === state.user.id; const owner = state.me.role === 'owner';
  const canManage = can('members.manage') && u.role !== 'owner' && (owner || u.role === 'member');
  const canEdit = self || canManage;
  const permList = Object.keys(PERM_LABEL);
  return {
    title: u.name,
    view: html`
      <section class="wide">
        ${back(`/t/${params.tid}/team`, 'Mon équipe')}
        <header class="head head--profile">${avatar(u, 84)}<div><h1 class="h1">${u.name}</h1>
          <p class="muted">@${u.username} · ${ROLE[u.role]}${u.title ? ' · ' + u.title : ''}</p>
          <p class="meta"><span class="presence presence--${u.status}"></span><span>${PRESENCE[u.status]}</span><span class="muted">Dans l'équipe depuis ${dateLabel(u.joinedAt)}</span></p></div>
          ${canEdit ? html`<div class="head__act"><button class="btn btn--line" id="edit">Modifier</button></div>` : ''}</header>
        <div class="cols">
          <div>
            <h2 class="h3">Spécialités</h2>${u.specialties.length ? chips(u.specialties) : html`<p class="muted">Aucune spécialité renseignée.</p>`}
            <h2 class="h3 sec">Missions en cours</h2>
            ${r.current.length ? html`<ul class="rows">${r.current.map((m) => html`<li><a class="row row--link" href="/t/${params.tid}/missions/${m.id}"><span class="row__main"><b>${m.title}</b>${m.deadline ? html`<span class="muted">Échéance ${dayLabel(m.deadline)}</span>` : ''}</span>${tag(m.status)}</a></li>`)}</ul>` : empty('Aucune mission en cours', '')}
            <h2 class="h3 sec">Historique de collaboration</h2>
            ${r.history.length ? html`<ul class="rows">${r.history.map((m) => html`<li class="row"><span class="row__main"><b>${m.title}</b><span class="muted">Terminée le ${dateLabel(m.doneAt)}</span></span></li>`)}</ul>` : html`<p class="muted">Aucune mission terminée pour le moment.</p>`}
          </div>
          <aside>
            <h2 class="h3">Charge actuelle</h2>
            <p class="load"><b class="blue">${u.openMissions}</b> mission${u.openMissions > 1 ? 's' : ''}<br><b class="blue">${u.openTasks}</b> tâche${u.openTasks > 1 ? 's' : ''} restante${u.openTasks > 1 ? 's' : ''}</p>
            ${canManage ? html`<h2 class="h3 sec">Rôle et accès</h2>
              ${owner ? html`<label class="field"><span class="field__l">Rôle</span><select class="input" id="role">${optionList([['member', 'Membre'], ['admin', 'Admin']], u.role)}</select></label>` : ''}
              ${u.role === 'member' ? html`<fieldset class="checks" id="perms"><legend class="field__l">Permissions</legend>${permList.map((p) => html`<label class="check"><input type="checkbox" value="${p}" ${u.perms.includes(p) ? raw('checked') : ''}><span>${PERM_LABEL[p]}</span></label>`)}</fieldset>` : html`<p class="muted small">Les admins disposent de toutes les permissions.</p>`}
              <p class="actions"><button class="btn btn--line" id="save">Enregistrer les accès</button><button class="btn btn--line" id="remove">Retirer de l'équipe</button></p>`
              : self && u.role !== 'owner' ? html`<p class="actions"><button class="btn btn--line" id="leave">Quitter l'équipe</button></p>` : ''}
          </aside>
        </div>
      </section>`,
    mount(root) {
      $('#edit', root)?.addEventListener('click', () => formDialog({
        title: 'Modifier la fiche',
        body: html`${field('Intitulé (facultatif)', html`<input class="input" name="title" maxlength="60" value="${u.title}" placeholder="Ex. Monteur principal">`)}
          ${field('Spécialités', html`<input class="input" name="specialties" value="${u.specialties.join(', ')}" placeholder="Montage, Motion design…">`, 'Séparées par des virgules. Suggestions : ' + SPECIALTIES.join(', ') + '.')}
          ${field('Statut', html`<select class="input" name="status">${optionList(Object.entries(PRESENCE), u.status)}</select>`)}`,
        onSubmit: async ({ fd }) => { await api.patch(`${base}/members/${u.id}`, { title: fd.get('title'), specialties: fd.get('specialties'), status: fd.get('status') }); toast('Fiche mise à jour.'); navigate(location.pathname); }
      }));
      $('#save', root)?.addEventListener('click', async () => {
        const body = {};
        if ($('#role', root)) body.role = $('#role', root).value;
        if ($('#perms', root) && (body.role || u.role) === 'member') body.permissions = $$('#perms input:checked', root).map((i) => i.value);
        try { await api.patch(`${base}/members/${u.id}`, body); toast('Accès mis à jour.'); navigate(location.pathname); } catch (ex) { toast(ex.message); }
      });
      const leave = (title, text, label, to) => async () => {
        if (await confirmDialog(title, text, label)) { try { await api.del(`${base}/members/${u.id}`); toast('Fait.'); navigate(to); } catch (ex) { toast(ex.message); } }
      };
      $('#remove', root)?.addEventListener('click', leave(`Retirer ${u.name} ?`, 'Ses assignations de missions et de tâches seront supprimées.', 'Retirer', `/t/${params.tid}/team`));
      $('#leave', root)?.addEventListener('click', leave('Quitter cette équipe ?', 'Vous perdrez l\'accès à ses missions, tâches et données.', 'Quitter', '/teams'));
    }
  };
}
