import { html } from '../util.js';
import { state, useTeam, teamHome, lastTeam } from '../state.js';
import { getContent } from '../content.js';

const bars = [38, 56, 44, 72, 60, 92];
const mock = html`
  <div class="mock" aria-hidden="true">
    <div class="mock__bar"><i></i><i></i><i></i></div>
    <div class="mock__body">
      <div class="mock__main">
        <small>Revenus totaux</small>
        <b class="blue">12 480 €</b>
        <div class="mock__chart">${bars.map((h, i) => html`<span style="--h:${h}%;--d:${i * 70}ms"></span>`)}</div>
        <ul class="mock__rows">
          <li><span>Clip YouTube — Studio Nord</span><em class="tag tag--in_progress">En cours</em></li>
          <li><span>Teaser motion design</span><em class="tag tag--delivered">Livrée</em></li>
          <li><span>Mixage podcast</span><em class="tag tag--done">Terminée</em></li>
        </ul>
        <div class="mock__task"><i></i><span>Exporter la version 4K</span><b class="blue">Haute</b></div>
      </div>
    </div>
  </div>`;

export default async function start() {
  if (state.user) { const t = lastTeam(); return { redirect: t ? `/t/${t.id}` : '/teams' }; }
  const c = await getContent();
  const feats = [1, 2, 3, 4, 5, 6];
  return {
    title: '',
    view: html`
      <div class="land">
        <section class="land-hero">
          <div class="land-hero__text">
            <p class="eyebrow" data-reveal>${c['hero.eyebrow']}</p>
            <h1 class="display" data-reveal>${c['hero.title']}</h1>
            <p class="lead lead--lg" data-reveal>${c['hero.lead']}</p>
            <div class="hero__act" data-reveal><a class="btn btn--lg" href="/auth?mode=join">${c['hero.cta1']}</a><a class="btn btn--line btn--lg" href="/auth">${c['hero.cta2']}</a></div>
          </div>
          <div class="land-hero__art" data-reveal>${mock}</div>
        </section>

        <section class="land-about">
          <div data-reveal><p class="eyebrow">${c['about.eyebrow']}</p><h2 class="h2">${c['about.title']}</h2></div>
          <div class="land-about__text" data-reveal><p>${c['about.text1']}</p><p>${c['about.text2']}</p></div>
        </section>

        <section class="land-sec">
          <h2 class="h2" data-reveal>${c['feat.title']}</h2>
          <ul class="feats">${feats.map((i) => html`<li class="feat" data-reveal style="--d:${(i % 3) * 80}ms"><span class="feat__n blue">0${i}</span><h3 class="h3">${c[`feat.${i}.title`]}</h3><p class="muted">${c[`feat.${i}.text`]}</p></li>`)}</ul>
        </section>

        <section class="land-sec">
          <h2 class="h2" data-reveal>${c['steps.title']}</h2>
          <ol class="steps-l">${[1, 2, 3].map((i) => html`<li data-reveal style="--d:${i * 80}ms"><b class="blue">${i}</b><div><h3 class="h3">${c[`step.${i}.title`]}</h3><p class="muted">${c[`step.${i}.text`]}</p></div></li>`)}</ol>
        </section>

        <section class="land-teams" data-reveal>
          <div><h2 class="h2">${c['teams.title']}</h2><p class="muted">${c['teams.text']}</p></div>
          <ul class="roles" aria-hidden="true"><li><b>Owner</b><span>Contrôle total</span></li><li><b>Admin</b><span>Membres et organisation</span></li><li><b>Member</b><span>Selon ses permissions</span></li></ul>
        </section>

        <section class="land-cta" data-reveal>
          <h2 class="h2">${c['cta.title']}</h2><p class="lead">${c['cta.text']}</p>
          <p><a class="btn btn--lg" href="/auth?mode=join">${c['cta.button']}</a></p>
        </section>

        <footer class="land-foot"><span>${c['footer.text']}</span></footer>
      </div>`
  };
}

export async function teamRedirect({ params }) {
  await useTeam(params.tid);
  return { redirect: teamHome(params.tid) };
}
