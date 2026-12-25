import { html, $, debounce } from '../util.js';
import { api } from '../api.js';
import { setUser } from '../state.js';
import { navigate } from '../router.js';
import { field } from '../components.js';

export default async function auth({ query }) {
  const join = query.mode === 'join';
  return {
    title: join ? 'Créer un compte' : 'Connexion',
    view: html`
      <section class="narrow">
        <h1 class="h1">${join ? 'Créer votre compte' : 'Content de vous revoir'}</h1>
        <p class="lead">${join ? 'Un compte, plusieurs équipes. Vous pouvez créer la vôtre ou rejoindre celle d\'un autre créateur.' : 'Connectez-vous pour retrouver vos équipes.'}</p>
        <form id="f" class="form" novalidate>
          ${join
            ? html`${field('Adresse e-mail', html`<input class="input" name="email" type="email" autocomplete="email" required>`)}
                   ${field('Nom d\'utilisateur', html`<input class="input" name="username" autocomplete="username" required minlength="3" maxlength="24" autocapitalize="none" spellcheck="false">`, html`<span id="uhint">Unique, c'est ce qui permet de vous inviter dans une équipe. Lettres, chiffres, _ et .</span>`)}
                   ${field('Nom affiché', html`<input class="input" name="name" autocomplete="name" required maxlength="60">`)}
                   ${field('Mot de passe', html`<input class="input" name="password" type="password" autocomplete="new-password" required minlength="10">`, '10 caractères minimum.')}`
            : html`${field('E-mail ou nom d\'utilisateur', html`<input class="input" name="email" autocomplete="username" required>`)}
                   ${field('Mot de passe', html`<input class="input" name="password" type="password" autocomplete="current-password" required>`)}`}
          <p class="err" id="err" role="alert" hidden></p>
          <button class="btn btn--lg" type="submit">${join ? 'Créer mon compte' : 'Se connecter'}</button>
        </form>
        <p class="muted">${join ? html`Déjà un compte ? <a class="link" href="/auth">Se connecter</a>` : html`Pas encore de compte ? <a class="link" href="/auth?mode=join">Créer un compte</a>`}</p>
      </section>`,
    mount(root) {
      const f = $('#f', root); const err = $('#err', root); const hint = $('#uhint', root);
      if (join) {
        const check = debounce(async () => {
          const v = f.username.value.trim().toLowerCase();
          if (v.length < 3) { hint.textContent = ''; return; }
          try { const r = await api.get('/api/username/' + encodeURIComponent(v)); hint.textContent = r.available ? 'Ce nom d\'utilisateur est disponible.' : 'Ce nom d\'utilisateur est indisponible ou invalide.'; hint.className = r.available ? 'ok' : 'bad'; } catch { /* ignore */ }
        });
        f.username.addEventListener('input', check);
      }
      f.addEventListener('submit', async (e) => {
        e.preventDefault(); err.hidden = true;
        const b = Object.fromEntries(new FormData(f));
        const btn = $('button[type=submit]', f); btn.disabled = true;
        try {
          const r = await api.post(join ? '/api/auth/register' : '/api/auth/login', b);
          await setUser(r.user);
          const next = query.next && query.next.startsWith('/') && !query.next.startsWith('//') ? query.next : '/';
          navigate(next, { replace: true });
        } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; }
      });
    }
  };
}
