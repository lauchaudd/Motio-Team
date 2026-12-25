import { html, raw, $, $$, toast, dayLabel, isLate, avatars, PRIORITY } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { pageHead, empty, formDialog, field, memberChecks, confirmDialog, optionList } from '../components.js';

export default async function todos({ params }) {
  await useTeam(params.tid);
  const base = `/api/teams/${params.tid}`; const manage = can('tasks.manage');
  const [first, mem] = await Promise.all([api.get(base + '/lists'), manage ? api.get(base + '/members') : { members: [] }]);
  let timer;

  const task = (k) => html`<li class="task ${k.done ? 'is-done' : ''}">
    <label class="task__chk"><input type="checkbox" data-task="${k.id}" ${k.done ? raw('checked') : ''}><span class="sr">${k.title}</span><i aria-hidden="true"></i></label>
    <span class="task__t">${k.title}</span>
    ${k.priority === 'high' && !k.done ? html`<span class="blue small">${PRIORITY.high}</span>` : k.priority === 'low' ? html`<span class="muted small">${PRIORITY.low}</span>` : ''}
    ${k.due ? html`<span class="small ${isLate(k.due) && !k.done ? 'late' : 'muted'}">${dayLabel(k.due)}</span>` : ''}
    ${avatars(k.assignees, 24)}
    ${manage ? html`<button class="link-btn" data-deltask="${k.id}" aria-label="Supprimer la tâche ${k.title}">Supprimer</button>` : ''}</li>`;
  const lists = (ls) => (ls.length ? html`${ls.map((l) => {
    const left = l.tasks.filter((k) => !k.done).length;
    return html`<section class="list"><header class="list__h"><h2 class="h3">${l.name}</h2><span class="muted small">${left} restante${left > 1 ? 's' : ''}</span>
      ${manage ? html`<span class="list__act"><button class="link-btn" data-addtask="${l.id}">Ajouter une tâche</button><button class="link-btn" data-dellist="${l.id}">Supprimer la liste</button></span>` : ''}</header>
      ${l.tasks.length ? html`<ul class="tasks">${l.tasks.map(task)}</ul>` : html`<p class="muted small">Aucune tâche dans cette liste.</p>`}</section>`;
  })}` : empty(manage ? 'Aucune liste pour le moment' : 'Aucune tâche ne vous est attribuée', manage ? 'Créez une liste, ajoutez des tâches et attribuez-les à vos membres.' : 'Les tâches attribuées par votre équipe apparaîtront ici.', manage ? html`<button class="btn" id="newlist2">Créer une liste</button>` : ''));

  return {
    title: 'To-do lists',
    view: html`<section class="wide">${pageHead('To-do lists', manage ? 'Les tâches de l\'équipe, synchronisées entre tous les membres.' : 'Vos tâches, synchronisées avec votre équipe.', manage ? html`<button class="btn" id="newlist">Nouvelle liste</button>` : '')}<div id="lists">${lists(first.lists)}</div></section>`,
    mount(root) {
      const box = $('#lists', root);
      const refresh = async (force) => {
        if (!force && (document.querySelector('dialog[open]') || document.visibilityState !== 'visible')) return;
        try { box.innerHTML = lists((await api.get(base + '/lists')).lists).s; } catch { /* ignore */ }
      };
      timer = setInterval(refresh, 12000);
      const newList = () => formDialog({ title: 'Nouvelle liste', submit: 'Créer', body: field('Nom de la liste', html`<input class="input" name="name" maxlength="60" required>`),
        onSubmit: async ({ fd }) => { await api.post(base + '/lists', { name: fd.get('name') }); await refresh(true); } });
      $('#newlist', root)?.addEventListener('click', newList);
      root.addEventListener('click', async (e) => {
        if (e.target.closest('#newlist2')) return newList();
        const add = e.target.closest('[data-addtask]'); const dl = e.target.closest('[data-dellist]'); const dt = e.target.closest('[data-deltask]');
        try {
          if (add) formDialog({ title: 'Nouvelle tâche', submit: 'Ajouter',
            body: html`${field('Tâche', html`<input class="input" name="title" maxlength="140" required>`)}
              <div class="two">${field('Priorité', html`<select class="input" name="priority">${optionList([['normal', 'Normale'], ['high', 'Haute'], ['low', 'Basse']], 'normal')}</select>`)}${field('Échéance (facultatif)', html`<input class="input" type="date" name="due">`)}</div>
              ${memberChecks(mem.members, 'assignees')}`,
            onSubmit: async ({ fd }) => { await api.post(`${base}/lists/${add.dataset.addtask}/tasks`, { title: fd.get('title'), priority: fd.get('priority'), due: fd.get('due') || null, assignees: fd.getAll('assignees').map(Number) }); await refresh(true); } });
          if (dl && await confirmDialog('Supprimer cette liste ?', 'Toutes ses tâches seront supprimées.', 'Supprimer')) { await api.del(`${base}/lists/${dl.dataset.dellist}`); await refresh(true); }
          if (dt) { await api.del(`${base}/tasks/${dt.dataset.deltask}`); await refresh(true); }
        } catch (ex) { toast(ex.message); }
      });
      root.addEventListener('change', async (e) => {
        const c = e.target.closest('[data-task]'); if (!c) return;
        c.closest('.task').classList.toggle('is-done', c.checked);
        try { await api.patch(`${base}/tasks/${c.dataset.task}`, { done: c.checked }); setTimeout(() => refresh(true), 500); } catch (ex) { toast(ex.message); c.checked = !c.checked; c.closest('.task').classList.toggle('is-done', c.checked); }
      });
    },
    unmount() { clearInterval(timer); }
  };
}
