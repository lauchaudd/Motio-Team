import { html, $, $$, toast } from '../util.js';
import { api } from '../api.js';
import { state, refreshAccount } from '../state.js';
import { navigate } from '../router.js';
import { pageHead, empty } from '../components.js';
import { ROLE } from '../util.js';

export default async function teams() {
  state.team = null; state.me = null;
  const inv = (await api.get('/api/invitations')).invitations;
  await refreshAccount();
  const list = state.teams;
  return {
    title: 'Mes équipes',
    view: html`
      <section class="narrow wide">
        ${pageHead('Mes équipes', 'Chaque équipe a ses propres missions, prestataires, tâches et finances.')}
        ${inv.length ? html`<h2 class="h3 sec">Invitations</h2><ul class="rows" id="inv">${inv.map((i) => html`
          <li class="row"><span class="row__main"><b>${i.team}</b><span class="muted">Invité·e par ${i.inviter} (@${i.inviterUsername})</span></span>
            <span class="row__act"><button class="btn btn--line btn--sm" data-act="decline" data-id="${i.id}">Refuser</button><button class="btn btn--sm" data-act="accept" data-id="${i.id}">Accepter</button></span></li>`)}</ul>` : ''}
        <h2 class="h3 sec">Vos équipes</h2>
        ${list.length ? html`<ul class="rows">${list.map((t) => html`<li><a class="row row--link" href="/t/${t.id}"><span class="row__main"><b>${t.name}</b><span class="muted">${t.members} membre${t.members > 1 ? 's' : ''}</span></span><span class="muted">${ROLE[t.role]}</span></a></li>`)}</ul>`
          : empty('Vous ne faites partie d\'aucune équipe', 'Créez la vôtre ci-dessous, ou attendez une invitation : donnez votre nom d\'utilisateur à la personne qui vous invite.')}
        <h2 class="h3 sec">Créer une équipe</h2>
        <form id="new" class="inline" novalidate>
          <input class="input" name="name" placeholder="Nom de l'équipe" maxlength="60" aria-label="Nom de l'équipe" required>
          <button class="btn" type="submit">Créer</button>
        </form>
        <p class="err" id="err" role="alert" hidden></p>
        <p class="muted small">Votre nom d'utilisateur : <b>@${state.user.username}</b></p>
      </section>`,
    mount(root) {
      const err = $('#err', root);
      $('#new', root).addEventListener('submit', async (e) => {
        e.preventDefault(); err.hidden = true;
        try { const r = await api.post('/api/teams', { name: e.target.name.value }); await refreshAccount(); navigate(`/t/${r.id}`); }
        catch (ex) { err.textContent = ex.message; err.hidden = false; }
      });
      $$('[data-act]', root).forEach((b) => b.addEventListener('click', async () => {
        try {
          const r = await api.post(`/api/invitations/${b.dataset.id}/${b.dataset.act}`);
          await refreshAccount();
          if (b.dataset.act === 'accept') { toast('Invitation acceptée.'); navigate(`/t/${r.teamId}`); } else { toast('Invitation refusée.'); navigate('/teams'); }
        } catch (ex) { toast(ex.message); }
      }));
    }
  };
}
