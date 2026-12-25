import { html, raw } from '../util.js';

export default async function notFound() {
  return { title: 'Page introuvable', view: html`<section class="narrow center"><h1 class="h1">Page introuvable</h1><p class="lead">Cette page n'existe pas ou a été déplacée.</p><p><a class="btn" href="/">Retour à l'accueil</a></p></section>` };
}
export const errorView = (e) => html`<section class="narrow center"><h1 class="h1">${e && e.status === 404 ? 'Introuvable' : 'Une erreur est survenue'}</h1><p class="lead">${e && e.message ? e.message : 'Réessayez dans un instant.'}</p><p><a class="btn" href="/">Retour à l'accueil</a></p></section>`;
