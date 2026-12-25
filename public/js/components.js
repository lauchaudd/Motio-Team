import { html, raw, esc, STATUS } from './util.js';

export const mark = (size = 26) => raw(`<svg class="mark" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><path d="M4 25C12 25 13 8 28 8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="28" cy="8" r="2.8" fill="var(--blue)"/></svg>`);

export const pageHead = (title, lead, action) => html`
  <header class="head">
    <div><h1 class="h1">${title}</h1>${lead ? html`<p class="lead">${lead}</p>` : ''}</div>
    ${action ? html`<div class="head__act">${action}</div>` : ''}
  </header>`;

export const empty = (title, text, action) => html`<div class="empty"><p class="empty__t">${title}</p>${text ? html`<p>${text}</p>` : ''}${action || ''}</div>`;

export const tag = (status) => html`<span class="tag tag--${status}">${STATUS[status] || status}</span>`;
export const chips = (list) => (list.length ? html`<span class="chips">${list.map((t) => html`<span>${t}</span>`)}</span>` : '');
export const back = (href, label) => html`<a class="back" href="${href}">← ${label}</a>`;

/** Formulaire en boîte de dialogue. onSubmit({ fd, form }) peut lever une erreur affichée à l'utilisateur. */
export function formDialog({ title, body, submit = 'Enregistrer', onSubmit, extra = '' }) {
  const d = document.createElement('dialog');
  d.className = 'dlg';
  d.innerHTML = html`<form class="dlg__f" novalidate>
      <h2 class="h3">${title}</h2>
      <div class="dlg__body">${body}</div>
      <p class="err" role="alert" hidden></p>
      <div class="dlg__act"><button type="button" class="btn btn--line" data-cancel>Annuler</button><button class="btn" type="submit">${submit}</button></div>
      ${raw(extra)}
    </form>`.s;
  document.body.append(d);
  const form = d.querySelector('form'); const err = d.querySelector('.err'); const btn = form.querySelector('[type=submit]');
  d.querySelector('[data-cancel]').addEventListener('click', () => d.close());
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); err.hidden = true; btn.disabled = true;
    try { await onSubmit({ fd: new FormData(form), form }); d.close(); }
    catch (ex) { err.textContent = ex.message || 'Une erreur est survenue.'; err.hidden = false; btn.disabled = false; }
  });
  d.showModal();
  form.querySelector('input:not([type=hidden]),textarea,select')?.focus();
  return d;
}

export function confirmDialog(title, text, label = 'Confirmer') {
  return new Promise((resolve) => {
    let ok = false;
    const d = formDialog({ title, body: html`<p class="muted">${text}</p>`, submit: label, onSubmit: async () => { ok = true; } });
    d.addEventListener('close', () => resolve(ok));
  });
}

export const field = (label, control, hint) => html`<label class="field"><span class="field__l">${label}</span>${control}${hint ? html`<span class="field__h">${hint}</span>` : ''}</label>`;
export const memberChecks = (members, name, selected = []) => html`<fieldset class="checks"><legend class="field__l">Assigné à</legend>${members.map((m) => html`
  <label class="check"><input type="checkbox" name="${name}" value="${m.id}" ${selected.includes(m.id) ? raw('checked') : ''}><span>${m.name} <i>@${m.username}</i></span></label>`)}</fieldset>`;
export const optionList = (items, sel) => items.map(([v, l]) => html`<option value="${v}" ${String(v) === String(sel) ? raw('selected') : ''}>${l}</option>`);
export { esc };
