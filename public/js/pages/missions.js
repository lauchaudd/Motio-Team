import { html, raw, $, $$, dayLabel, isLate, toast, avatars } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { pageHead, empty, tag, formDialog, field, memberChecks } from '../components.js';
import { navigate } from '../router.js';
import { STATUS } from '../util.js';

export async function missionForm(base, members, m, after) {
  formDialog({
    title: m ? 'Modifier la mission' : 'Nouvelle mission',
    submit: m ? 'Enregistrer' : 'Créer la mission',
    body: html`
      ${field('Titre', html`<input class="input" name="title" maxlength="100" value="${m ? m.title : ''}" required>`)}
      ${field('Description', html`<textarea class="input" name="description" rows="4" maxlength="3000">${m ? m.description : ''}</textarea>`)}
      ${field('Références et informations', html`<textarea class="input" name="refs" rows="3" maxlength="3000" placeholder="Liens de références, consignes de style, formats…">${m ? m.refs : ''}</textarea>`)}
      ${field('Échéance', html`<input class="input" type="date" name="deadline" value="${m && m.deadline ? m.deadline : ''}">`)}
      ${members.length ? memberChecks(members, 'assignees', m ? m.assignees.map((a) => a.id) : []) : ''}`,
    onSubmit: async ({ fd }) => {
      const body = { title: fd.get('title'), description: fd.get('description'), refs: fd.get('refs'), deadline: fd.get('deadline') || null, assignees: fd.getAll('assignees').map(Number) };
      const r = m ? await api.patch(`${base}/missions/${m.id}`, body) : await api.post(`${base}/missions`, body);
      toast(m ? 'Mission mise à jour.' : 'Mission créée.');
      after(r);
    }
  });
}

export default async function missions({ params, query }) {
  await useTeam(params.tid);
  const base = `/api/teams/${params.tid}`; const manage = can('missions.manage');
  const [r, mem] = await Promise.all([api.get(base + '/missions'), manage ? api.get(base + '/members') : { members: [] }]);
  const filter = STATUS[query.s] ? query.s : '';
  const list = r.missions.filter((m) => !filter || m.status === filter);
  const filters = [['', 'Toutes'], ...Object.entries(STATUS)];
  return {
    title: 'Missions',
    view: html`
      <section class="wide">
        ${pageHead('Missions', manage ? 'Ce que votre équipe produit, et pour quand.' : 'Les missions qui vous sont confiées.', manage ? html`<button class="btn" id="new">Nouvelle mission</button>` : '')}
        ${r.missions.length ? html`<nav class="filters" aria-label="Filtrer par statut">${filters.map(([k, l]) => html`<a href="?${k ? 's=' + k : ''}" ${k === filter ? raw('aria-current="true"') : ''}>${l}</a>`)}</nav>` : ''}
        ${list.length ? html`<ul class="rows">${list.map((m) => html`<li><a class="row row--link" href="/t/${params.tid}/missions/${m.id}">
            <span class="row__main"><b>${m.title}</b><span class="muted">${m.assignees.length ? m.assignees.map((a) => a.name).join(', ') : 'Personne d\'assigné'}</span></span>
            ${m.deadline ? html`<span class="${isLate(m.deadline) && m.status !== 'done' ? 'late' : 'muted'}">${dayLabel(m.deadline)}</span>` : ''}
            ${avatars(m.assignees, 26)}${tag(m.status)}</a></li>`)}</ul>`
          : r.missions.length ? empty('Aucune mission avec ce statut', '', html`<a class="link" href="?">Voir toutes les missions</a>`)
          : empty(manage ? 'Aucune mission pour le moment' : 'Aucune mission ne vous a été confiée', manage ? 'Créez une mission, assignez un ou plusieurs prestataires et suivez les livraisons.' : 'Dès qu\'une mission vous sera assignée, elle apparaîtra ici.', manage ? html`<button class="btn" id="new2">Créer une mission</button>` : '')}
      </section>`,
    mount(root) {
      const open = () => missionForm(base, mem.members, null, (x) => navigate(`/t/${params.tid}/missions/${x.id}`));
      $('#new', root)?.addEventListener('click', open); $('#new2', root)?.addEventListener('click', open);
    }
  };
}
