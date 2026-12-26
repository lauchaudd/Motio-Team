import { boot, state, refreshAccount } from './state.js';
import { route, resolve } from './router.js';
import { initShell } from './shell.js';

const lazy = (file, fn = 'default') => (ctx) => import(`./pages/${file}.js`).then((m) => m[fn](ctx));

route('/', lazy('start'), { name: 'home' });
route('/auth', lazy('auth'), { name: 'auth', guest: true });
route('/teams', lazy('teams'), { name: 'teams', auth: true });
route('/settings', lazy('settings'), { name: 'settings', auth: true });
route('/t/:tid', lazy('start', 'teamRedirect'), { name: 'team-home', auth: true });
route('/t/:tid/dashboard', lazy('dashboard'), { name: 'dashboard', auth: true });
route('/t/:tid/missions', lazy('missions'), { name: 'missions', auth: true });
route('/t/:tid/missions/:id', lazy('mission'), { name: 'mission', auth: true });
route('/t/:tid/team', lazy('team'), { name: 'team', auth: true });
route('/t/:tid/team/:uid', lazy('member'), { name: 'member', auth: true });
route('/t/:tid/todos', lazy('todos'), { name: 'todos', auth: true });
route('/t/:tid/deliveries', lazy('deliveries'), { name: 'deliveries', auth: true });
route('/admin', lazy('admin'), { name: 'admin', auth: true });
route('/404', lazy('notfound'), { name: 'notfound' });

(async () => {
  try { await boot(); } catch { /* hors ligne : on continue déconnecté */ }
  initShell();
  await resolve();
  setInterval(() => { if (document.visibilityState === 'visible' && state.user) refreshAccount().catch(() => {}); }, 60000);
})();
