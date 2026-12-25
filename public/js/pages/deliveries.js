import { html, raw, $, dateLabel, avatar } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { pageHead, empty } from '../components.js';

const D = { submitted: 'À examiner', changes_requested: 'Modifications demandées', approved: 'Validée' };

export default async function deliveries({ params, query }) {
  await useTeam(params.tid);
  const r = await api.get(`/api/teams/${params.tid}/deliveries`);
  const manage = can('missions.manage');
  const f = D[query.s] ? query.s : '';
  const list = r.deliveries.filter((d) => !f || d.status === f);
  return {
    title: 'Livraisons',
    view: html`
      <section class="wide">
        ${pageHead('Livraisons', manage ? 'Les fichiers envoyés par vos prestataires, via des liens externes.' : 'Vos livraisons et les retours de l\'équipe.')}
        ${r.deliveries.length ? html`<nav class="filters" aria-label="Filtrer par statut">${[['', 'Toutes'], ...Object.entries(D)].map(([k, l]) => html`<a href="?${k ? 's=' + k : ''}" ${k === f ? raw('aria-current="true"') : ''}>${l}</a>`)}</nav>` : ''}
        ${list.length ? html`<ul class="rows">${list.map((d) => html`<li class="row row--col">
            <div class="row__line"><span class="row__main"><a href="/t/${params.tid}/missions/${d.missionId}"><b>${d.mission}</b></a><span class="muted">${d.author} · ${dateLabel(d.createdAt)}</span></span><span class="tag tag--${d.status}">${D[d.status]}</span></div>
            <a class="link" href="${d.url}" target="_blank" rel="noopener noreferrer">Ouvrir le lien de livraison</a>
            ${d.feedback ? html`<p class="feedback"><b>Retour :</b> ${d.feedback}</p>` : ''}</li>`)}</ul>`
          : empty('Aucune livraison', manage ? 'Quand un prestataire enverra un lien, il apparaîtra ici.' : 'Vos livraisons apparaîtront ici après leur envoi depuis une mission.')}
      </section>`
  };
}
