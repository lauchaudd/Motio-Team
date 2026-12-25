import { html } from '../util.js';
import { state, useTeam, teamHome, lastTeam } from '../state.js';

export default async function start() {
  if (state.user) { const t = lastTeam(); return { redirect: t ? `/t/${t.id}` : '/teams' }; }
  return {
    title: '',
    view: html`
      <section class="hero">
        <h1 class="display">Votre équipe créative, au même endroit.</h1>
        <p class="lead">Missions, prestataires, livraisons, tâches et finances. Sans le bruit.</p>
        <div class="hero__act"><a class="btn btn--lg" href="/auth?mode=join">Créer un compte</a><a class="btn btn--line btn--lg" href="/auth">Se connecter</a></div>
      </section>`
  };
}

export async function teamRedirect({ params }) {
  await useTeam(params.tid);
  return { redirect: teamHome(params.tid) };
}
