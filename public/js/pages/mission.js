import { html, raw, $, $$, dateLabel, dayLabel, isLate, toast, linkify, avatar, STATUS } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { tag, back, empty, formDialog, field, confirmDialog } from '../components.js';
import { navigate } from '../router.js';
import { missionForm } from './missions.js';

const D = { submitted: 'Livraison reçue', changes_requested: 'Modifications demandées', approved: 'Validée' };
const ORDER = ['pending', 'accepted', 'in_progress', 'delivered', 'done'];

export default async function mission({ params }) {
  await useTeam(params.tid);
  const base = `/api/teams/${params.tid}`; const url = `${base}/missions/${params.id}`;
  const manage = can('missions.manage');
  const [r, mem] = await Promise.all([api.get(url), manage ? api.get(base + '/members') : { members: [] }]);
  const m = r.mission; const idx = ORDER.indexOf(m.status);
  const canDeliver = r.mine && ['accepted', 'in_progress'].includes(m.status);
  const act = [];
  if (r.mine && m.status === 'pending') act.push(html`<button class="btn" data-a="accept">Accepter la mission</button>`);
  if ((r.mine || manage) && m.status === 'accepted') act.push(html`<button class="btn btn--line" data-a="start">Démarrer</button>`);
  if (canDeliver) act.push(html`<button class="btn" id="deliver">Envoyer une livraison</button>`);
  if (manage && m.status !== 'done') act.push(html`<button class="btn btn--line" data-a="complete">Marquer comme terminée</button>`);

  return {
    title: m.title,
    view: html`
      <section class="wide">
        ${back(`/t/${params.tid}/missions`, 'Missions')}
        <header class="head"><div><h1 class="h1">${m.title}</h1>
          <p class="meta">${tag(m.status)}${m.deadline ? html`<span class="${isLate(m.deadline) && m.status !== 'done' ? 'late' : 'muted'}">Échéance : ${dateLabel(m.deadline)}</span>` : ''}</p></div>
          ${manage ? html`<div class="head__act"><button class="btn btn--line" id="edit">Modifier</button><button class="btn btn--line" id="del">Supprimer</button></div>` : ''}</header>
        <ol class="steps" aria-label="Avancement">${ORDER.map((s, i) => html`<li class="${i < idx ? 'is-done' : i === idx ? 'is-now' : ''}" ${i === idx ? raw('aria-current="step"') : ''}>${STATUS[s]}</li>`)}</ol>
        ${act.length ? html`<div class="actions">${act}</div>` : ''}
        <div class="cols">
          <div>
            <h2 class="h3">Description</h2>
            <p class="prose">${m.description ? linkify(m.description) : html`<span class="muted">Aucune description.</span>`}</p>
            ${m.refs ? html`<h2 class="h3 sec">Références et informations</h2><p class="prose">${linkify(m.refs)}</p>` : ''}
          </div>
          <aside><h2 class="h3">Prestataires</h2>
            ${m.assignees.length ? html`<ul class="people">${m.assignees.map((a) => html`<li><a href="/t/${params.tid}/team/${a.id}">${avatar(a, 32)}<span><b>${a.name}</b><i>@${a.username}</i></span></a></li>`)}</ul>` : html`<p class="muted">Personne n'est assigné pour l'instant.</p>`}
          </aside>
        </div>
        <h2 class="h3 sec">Livraisons</h2>
        ${r.deliveries.length ? html`<ul class="rows">${r.deliveries.map((d, i) => html`<li class="row row--col">
            <div class="row__line"><span class="row__main"><b>${d.author}</b><span class="muted">${dateLabel(d.createdAt)}</span></span><span class="tag tag--${d.status}">${D[d.status]}</span></div>
            <a class="link" href="${d.url}" target="_blank" rel="noopener noreferrer">Ouvrir le lien de livraison</a>
            ${d.note ? html`<p class="prose">${linkify(d.note)}</p>` : ''}
            ${d.feedback ? html`<p class="feedback"><b>Retour :</b> ${d.feedback}</p>` : ''}
            ${manage && d.status === 'submitted' && i === 0 ? html`<div class="actions"><button class="btn" data-review="approve" data-id="${d.id}">Valider la livraison</button><button class="btn btn--line" data-review="request_changes" data-id="${d.id}">Demander des modifications</button></div>` : ''}</li>`)}</ul>`
          : empty('Aucune livraison', canDeliver ? 'Collez le lien Google Drive, SwissTransfer ou autre de votre fichier.' : 'Les liens de livraison envoyés par les prestataires apparaîtront ici.')}
      </section>`,
    mount(root) {
      const reload = () => navigate(location.pathname);
      $$('[data-a]', root).forEach((b) => b.addEventListener('click', async () => {
        try { await api.post(`${url}/action`, { action: b.dataset.a }); toast('Statut mis à jour.'); reload(); } catch (ex) { toast(ex.message); }
      }));
      $('#deliver', root)?.addEventListener('click', () => formDialog({
        title: 'Envoyer une livraison', submit: 'Envoyer',
        body: html`${field('Lien du fichier', html`<input class="input" name="url" type="url" placeholder="https://drive.google.com/…" required>`, 'Google Drive, SwissTransfer ou tout autre lien https. Vérifiez que le lien est accessible à votre équipe.')}
          ${field('Message (facultatif)', html`<textarea class="input" name="note" rows="3" maxlength="800"></textarea>`)}`,
        onSubmit: async ({ fd }) => { await api.post(`${url}/deliveries`, { url: fd.get('url'), note: fd.get('note') }); toast('Livraison envoyée.'); reload(); }
      }));
      $$('[data-review]', root).forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (b.dataset.review === 'approve') {
          api.post(`${base}/deliveries/${id}/review`, { action: 'approve' }).then(() => { toast('Livraison validée.'); reload(); }).catch((ex) => toast(ex.message));
        } else formDialog({
          title: 'Demander des modifications', submit: 'Envoyer la demande',
          body: field('Que faut-il changer ?', html`<textarea class="input" name="feedback" rows="4" maxlength="800" required></textarea>`),
          onSubmit: async ({ fd }) => { await api.post(`${base}/deliveries/${id}/review`, { action: 'request_changes', feedback: fd.get('feedback') }); toast('Demande envoyée.'); reload(); }
        });
      }));
      $('#edit', root)?.addEventListener('click', () => missionForm(base, mem.members, m, reload));
      $('#del', root)?.addEventListener('click', async () => {
        if (await confirmDialog('Supprimer cette mission ?', 'Ses livraisons seront aussi supprimées. Cette action est définitive.', 'Supprimer')) {
          try { await api.del(url); toast('Mission supprimée.'); navigate(`/t/${params.tid}/missions`); } catch (ex) { toast(ex.message); }
        }
      });
    }
  };
}
