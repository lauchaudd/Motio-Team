import { html, raw, $, $$, money, dateLabel, today, toast } from '../util.js';
import { api } from '../api.js';
import { useTeam, can } from '../state.js';
import { pageHead, empty, formDialog, field, optionList, confirmDialog } from '../components.js';
import { navigate } from '../router.js';

function chart(data, mode) {
  const W = 680; const H = 230; const pad = { l: 8, r: 8, t: 16, b: 30 };
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const bw = (W - pad.l - pad.r) / data.length;
  const y = (v) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const bars = data.map((d, i) => {
    const x = pad.l + i * bw; const w = Math.min(22, bw * 0.28);
    const cx = x + bw / 2;
    return `<g><title>${d.label} : revenus ${money(d.income)}, dépenses ${money(d.expense)}</title>
      <rect x="${cx - w - 2}" y="${y(d.income)}" width="${w}" height="${H - pad.b - y(d.income)}" rx="3" class="bar bar--in"/>
      <rect x="${cx + 2}" y="${y(d.expense)}" width="${w}" height="${H - pad.b - y(d.expense)}" rx="3" class="bar bar--out"/>
      <text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${d.label}</text></g>`;
  }).join('');
  const empty0 = data.every((d) => !d.income && !d.expense);
  return raw(`<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="Revenus et dépenses par ${mode === 'months' ? 'mois' : 'semaine'}">
    <line x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}" class="base"/>
    ${empty0 ? `<text x="${W / 2}" y="${H / 2 - 8}" text-anchor="middle" class="ax">Aucune donnée sur cette période</text>` : `<text x="${pad.l}" y="${pad.t - 4}" class="ax">${money(max)}</text>`}
    ${bars}</svg>`);
}

export default async function dashboard({ params }) {
  await useTeam(params.tid);
  if (!can('finance.view')) return { redirect: `/t/${params.tid}/missions` };
  const base = `/api/teams/${params.tid}`;
  const [s, en, ms, mem] = await Promise.all([api.get(base + '/finance/summary'), api.get(base + '/finance/entries'), api.get(base + '/missions'), api.get(base + '/members')]);
  const manage = can('finance.manage');
  let mode = 'months';
  const stat = (label, value, blue) => html`<div class="stat"><dt>${label}</dt><dd class="${blue ? 'blue' : ''}">${value}</dd></div>`;

  return {
    title: 'Dashboard',
    view: html`
      <section class="wide">
        ${pageHead('Dashboard', 'Les performances financières de votre activité.', manage ? html`<button class="btn" id="add">Ajouter une entrée</button>` : '')}
        <div class="hero-num"><span class="muted">Revenus totaux</span><b class="blue">${money(s.revenue)}</b></div>
        <dl class="stats">
          ${stat('Encaissés', money(s.collected), true)}${stat('En attente', money(s.pending), true)}
          ${stat('Dépenses prestataires', money(s.providerExpenses))}${stat('Résultat estimé', money(s.result), true)}
          ${stat('Missions vendues', String(s.sold))}${stat('Panier moyen', money(s.average))}
        </dl>
        <div class="chart-head"><h2 class="h3">Évolution</h2>
          <div class="seg" role="tablist"><button role="tab" data-m="months" aria-selected="true">6 mois</button><button role="tab" data-m="weeks" aria-selected="false">8 semaines</button></div></div>
        <div id="chart">${chart(s.months, 'months')}</div>
        <p class="legend"><span><i class="dot dot--in"></i>Revenus</span><span><i class="dot dot--out"></i>Dépenses</span></p>
        <h2 class="h3 sec">Mouvements</h2>
        <div id="entries">${entries(en.entries, manage)}</div>
      </section>`,
    mount(root) {
      $$('[data-m]', root).forEach((b) => b.addEventListener('click', () => {
        mode = b.dataset.m;
        $$('[data-m]', root).forEach((x) => x.setAttribute('aria-selected', String(x === b)));
        $('#chart', root).innerHTML = chart(s[mode], mode).s;
      }));
      $('#add', root)?.addEventListener('click', () => openEntry(base, ms.missions, mem.members));
      root.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-del]'); if (!b) return;
        if (await confirmDialog('Supprimer cette entrée ?', 'Les totaux seront recalculés.', 'Supprimer')) {
          try { await api.del(`${base}/finance/entries/${b.dataset.del}`); toast('Entrée supprimée.'); navigate(location.pathname); } catch (ex) { toast(ex.message); }
        }
      });
    }
  };
}

const entries = (list, manage) => (list.length
  ? html`<ul class="rows rows--tight">${list.map((e) => html`<li class="row"><span class="row__main"><b>${e.label}</b><span class="muted">${dateLabel(e.date)}${e.mission ? ' · ' + e.mission : ''}${e.provider ? ' · ' + e.provider : ''}${e.status === 'pending' ? ' · en attente' : ''}</span></span>
      <span class="amt ${e.kind === 'income' ? 'blue' : ''}">${e.kind === 'income' ? '+' : '−'} ${money(e.amount)}</span>${manage ? html`<button class="link-btn" data-del="${e.id}" aria-label="Supprimer ${e.label}">Supprimer</button>` : ''}</li>`)}</ul>`
  : empty('Aucun mouvement pour le moment', 'Renseignez les revenus de vos missions et les sommes versées à vos prestataires : le dashboard se remplit tout seul.'));

function openEntry(base, missions, members) {
  formDialog({
    title: 'Nouvelle entrée',
    submit: 'Ajouter',
    body: html`
      <div class="two">${field('Type', html`<select class="input" name="kind"><option value="income">Revenu</option><option value="expense">Dépense</option></select>`)}
        ${field('Montant (€)', html`<input class="input" name="amount" inputmode="decimal" placeholder="1 200" required>`)}</div>
      ${field('Libellé', html`<input class="input" name="label" maxlength="100" placeholder="Ex. Clip YouTube, client Dupont" required>`)}
      <div class="two">${field('Statut', html`<select class="input" name="status"><option value="paid">Encaissé / payé</option><option value="pending">En attente</option></select>`)}
        ${field('Date', html`<input class="input" type="date" name="date" value="${today()}">`)}</div>
      ${field('Mission liée (facultatif)', html`<select class="input" name="missionId"><option value="">Aucune</option>${optionList(missions.map((m) => [m.id, m.title]))}</select>`)}
      ${field('Prestataire payé (dépenses)', html`<select class="input" name="providerId"><option value="">Aucun</option>${optionList(members.map((m) => [m.id, m.name]))}</select>`)}`,
    onSubmit: async ({ fd }) => { await api.post(base + '/finance/entries', Object.fromEntries(fd)); toast('Entrée ajoutée.'); navigate(location.pathname); }
  });
}
