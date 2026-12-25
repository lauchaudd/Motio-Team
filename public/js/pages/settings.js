import { html, $, $$, toast, avatar, imageToAvatar } from '../util.js';
import { api } from '../api.js';
import { state, setUser, refreshAccount, can } from '../state.js';
import { pageHead, field, confirmDialog } from '../components.js';
import { navigate } from '../router.js';
import { logout } from '../shell.js';

export default async function settings() {
  const u = state.user; const t = state.team && state.me ? state.team : null;
  return {
    title: 'Paramètres',
    view: html`
      <section class="narrow wide">
        ${pageHead('Paramètres')}
        <h2 class="h3 sec">Profil</h2>
        <form id="profile" class="form" novalidate>
          <div class="avatar-edit">${avatar(u, 72)}<span><label class="btn btn--line btn--sm" for="file">Changer la photo</label><input id="file" type="file" accept="image/png,image/jpeg,image/webp" hidden>${u.avatar ? html` <button type="button" class="link-btn" id="rmphoto">Retirer</button>` : ''}</span></div>
          ${field('Nom affiché', html`<input class="input" name="name" value="${u.name}" maxlength="60" required>`)}
          <p class="muted small">Nom d'utilisateur : <b>@${u.username}</b> (non modifiable) · ${u.email}</p>
          <p class="err" id="perr" role="alert" hidden></p>
          <div><button class="btn" type="submit">Enregistrer</button></div>
        </form>
        ${t ? html`<h2 class="h3 sec">Équipe : ${t.name}</h2>
          ${can('members.manage') ? html`<form id="rename" class="inline" novalidate><input class="input" name="name" value="${t.name}" maxlength="60" aria-label="Nom de l'équipe"><button class="btn btn--line" type="submit">Renommer</button></form>` : ''}
          <p class="actions">${state.me.role === 'owner' ? html`<button class="btn btn--line" id="delteam">Supprimer l'équipe</button>` : html`<button class="btn btn--line" id="leave">Quitter l'équipe</button>`}</p>` : ''}
        <h2 class="h3 sec">Mot de passe</h2>
        <form id="pwd" class="form" novalidate>
          ${field('Mot de passe actuel', html`<input class="input" type="password" name="current" autocomplete="current-password" required>`)}
          ${field('Nouveau mot de passe', html`<input class="input" type="password" name="next" autocomplete="new-password" minlength="10" required>`, '10 caractères minimum.')}
          <p class="err" id="werr" role="alert" hidden></p>
          <div><button class="btn btn--line" type="submit">Changer le mot de passe</button></div>
        </form>
        <h2 class="h3 sec">Session</h2>
        <p><button class="btn btn--line" id="logout">Se déconnecter</button></p>
      </section>`,
    mount(root) {
      const perr = $('#perr', root);
      const saveProfile = async (body) => { perr.hidden = true; try { const r = await api.patch('/api/me', body); state.user = r.user; toast('Profil mis à jour.'); navigate('/settings'); } catch (ex) { perr.textContent = ex.message; perr.hidden = false; } };
      $('#profile', root).addEventListener('submit', (e) => { e.preventDefault(); saveProfile({ name: e.target.name.value }); });
      $('#file', root).addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; try { saveProfile({ avatar: await imageToAvatar(f) }); } catch (ex) { perr.textContent = ex.message; perr.hidden = false; } });
      $('#rmphoto', root)?.addEventListener('click', () => saveProfile({ avatar: null }));
      $('#rename', root)?.addEventListener('submit', async (e) => { e.preventDefault(); try { await api.patch(`/api/teams/${t.id}`, { name: e.target.name.value }); state.team = { ...state.team, name: e.target.name.value.trim() }; await refreshAccount(); toast('Équipe renommée.'); navigate('/settings'); } catch (ex) { toast(ex.message); } });
      $('#delteam', root)?.addEventListener('click', async () => { if (await confirmDialog('Supprimer cette équipe ?', 'Missions, tâches, livraisons et données financières seront supprimées définitivement pour tous les membres.', 'Supprimer définitivement')) { try { await api.del(`/api/teams/${t.id}`); await refreshAccount(); state.team = null; state.me = null; toast('Équipe supprimée.'); navigate('/teams'); } catch (ex) { toast(ex.message); } } });
      $('#leave', root)?.addEventListener('click', async () => { if (await confirmDialog('Quitter cette équipe ?', 'Vous perdrez l\'accès à ses données.', 'Quitter')) { try { await api.del(`/api/teams/${t.id}/members/${state.user.id}`); state.team = null; state.me = null; navigate('/teams'); } catch (ex) { toast(ex.message); } } });
      $('#pwd', root).addEventListener('submit', async (e) => { e.preventDefault(); const w = $('#werr', root); w.hidden = true; try { await api.post('/api/me/password', { current: e.target.current.value, next: e.target.next.value }); e.target.reset(); toast('Mot de passe modifié.'); } catch (ex) { w.textContent = ex.message; w.hidden = false; } });
      $('#logout', root).addEventListener('click', logout);
    }
  };
}
