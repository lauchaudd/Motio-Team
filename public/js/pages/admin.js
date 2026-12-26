import { html, $, $$, toast } from '../util.js';
import { api } from '../api.js';
import { state } from '../state.js';
import { navigate } from '../router.js';
import { field, pageHead } from '../components.js';
import notFound from './notfound.js';

function forcePassword() {
  return {
    title: 'Administration',
    view: html`
      <section class="narrow">
        <h1 class="h1">Sécurisez l'accès admin</h1>
        <p class="lead">Vous utilisez le mot de passe initial. Choisissez-en un nouveau avant d'accéder à l'éditeur.</p>
        <form id="pw" class="form" novalidate>
          ${field('Mot de passe actuel', html`<input class="input" type="password" name="current" autocomplete="current-password" required>`)}
          ${field('Nouveau mot de passe', html`<input class="input" type="password" name="next" autocomplete="new-password" minlength="10" required>`, '10 caractères minimum, différent du mot de passe initial.')}
          <p class="err" id="err" role="alert" hidden></p>
          <button class="btn btn--lg" type="submit">Enregistrer et continuer</button>
        </form>
      </section>`,
    mount(root) {
      $('#pw', root).addEventListener('submit', async (e) => {
        e.preventDefault(); const err = $('#err', root); err.hidden = true;
        try { await api.post('/api/me/password', { current: e.target.current.value, next: e.target.next.value }); state.user.mustChange = false; toast('Mot de passe modifié.'); navigate('/admin'); }
        catch (ex) { err.textContent = ex.message; err.hidden = false; }
      });
    }
  };
}

export default async function admin() {
  if (!state.user.admin) return notFound();
  if (state.user.mustChange) return forcePassword();
  const { fields } = await api.get('/api/admin/content');
  const sections = [...new Set(fields.map((f) => f.section))];
  return {
    title: 'Administration',
    view: html`
      <section class="wide">
        ${pageHead('Administration', 'Modifiez les titres et les textes du site. Laissez un champ vide, ou cliquez sur « Rétablir », pour revenir au texte d\'origine.', html`<a class="btn btn--line" href="/" target="_blank" rel="noopener">Voir le site</a>`)}
        <form id="ed" novalidate>
          ${sections.map((s) => html`<fieldset class="ed-sec"><legend class="h3">${s}</legend>
            ${fields.filter((f) => f.section === s).map((f) => html`<div class="ed-f">
              <div class="ed-f__h"><label class="field__l" for="f-${f.key}">${f.label}</label><button type="button" class="link-btn" data-reset="${f.key}">Rétablir</button></div>
              ${f.long ? html`<textarea class="input" id="f-${f.key}" name="${f.key}" rows="3" maxlength="${f.max}">${f.value}</textarea>` : html`<input class="input" id="f-${f.key}" name="${f.key}" maxlength="${f.max}" value="${f.value}">`}
            </div>`)}</fieldset>`)}
          <div class="savebar" role="region" aria-label="Enregistrement"><span id="state" class="muted small">Aucune modification</span><button class="btn" id="save" type="submit" disabled>Enregistrer</button></div>
        </form>
      </section>`,
    mount(root) {
      const form = $('#ed', root); const save = $('#save', root); const st = $('#state', root);
      const orig = Object.fromEntries(fields.map((f) => [f.key, f.value]));
      const defs = Object.fromEntries(fields.map((f) => [f.key, f.def]));
      const dirty = () => fields.filter((f) => form.elements[f.key].value.trim() !== orig[f.key]);
      const sync = () => { const n = dirty().length; save.disabled = !n; st.textContent = n ? `${n} modification${n > 1 ? 's' : ''} non enregistrée${n > 1 ? 's' : ''}` : 'Aucune modification'; };
      form.addEventListener('input', sync);
      $$('[data-reset]', root).forEach((b) => b.addEventListener('click', () => { form.elements[b.dataset.reset].value = defs[b.dataset.reset]; sync(); }));
      form.addEventListener('submit', async (e) => {
        e.preventDefault(); save.disabled = true;
        const values = Object.fromEntries(dirty().map((f) => [f.key, form.elements[f.key].value]));
        try {
          await api.put('/api/admin/content', { values });
          Object.keys(values).forEach((k) => { const v = values[k].trim(); orig[k] = v || defs[k]; form.elements[k].value = orig[k]; });
          toast('Modifications enregistrées.'); sync();
        } catch (ex) { toast(ex.message); sync(); }
      });
    }
  };
}
