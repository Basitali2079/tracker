// Safety check: stops with a clear message if config.js is not filled in, or holds a secret key.
(function () {
  let msg = null;
  const key = String(SUPABASE_ANON_KEY || '');
  let role = '';
  try { role = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch (e) {}
  let base = '';
  try { base = new URL(SUPABASE_URL).origin; } catch (e) {}
  if (!base.startsWith('https://') || !key || /^PASTE/.test(key)) {
    msg = 'Open config.js and paste your Supabase Project URL and your publishable key (sb_publishable_...).';
  } else if (/^sb_secret_/.test(key) || role === 'service_role') {
    msg = 'config.js contains a SECRET key. Never put a secret key in a web page. Delete it in Supabase and use the publishable key (sb_publishable_...) instead.';
  }
  if (msg) {
    document.querySelector('main').innerHTML = '<div class="card auth"><h2>Setup needed</h2><p>' + msg + '</p></div>';
    throw new Error(msg);
  }
})();

const db = supabase.createClient(new URL(SUPABASE_URL).origin, SUPABASE_ANON_KEY);
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 2) => Number(n).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });

// months counted = calendar months from the start month up to the end month (or this month if still running)
function monthsBetween(a, b) { return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1; }

// Monthly model: after-tax per month, commission per month, months so far, totals
function calc(p) {
  const cost = Number(p.cost) || 0;
  const after = cost * (1 - (Number(p.tax_rate) || 0) / 100);
  const comm = after * (Number(p.commission_pct) || 0) / 100;
  const fx = Number(p.fx_rate) || 0;
  const today = new Date();
  const start = p.start_date ? new Date(p.start_date + 'T00:00') : null;
  const end = p.end_date ? new Date(p.end_date + 'T00:00') : null;
  let done = 0, total = null, status = 'No dates';
  if (start) {
    if (start > today) { status = 'Upcoming'; }
    else if (end && end < today) { status = 'Ended'; done = monthsBetween(start, end); }
    else { status = 'Running'; done = monthsBetween(start, today); }
    if (end) total = Math.max(0, monthsBetween(start, end));
  }
  return {
    after, comm, fx, hasFx: fx > 0, pkr: comm * fx, done, total, status,
    earned: comm * done, earnedPkr: comm * done * fx,
    expected: total == null ? null : comm * total, expectedPkr: total == null ? null : comm * total * fx
  };
}

// Shows the login box when logged out, the page (#appView) when logged in.
// onReady(user) runs once after login.
function boot(onReady) {
  const sec = document.createElement('section');
  sec.id = 'authView';
  sec.className = 'card auth hidden';
  sec.innerHTML = `
    <h1>Commission tracker</h1>
    <p style="color:var(--muted)">Log in to see your projects on any device.</p>
    <div style="margin-bottom:10px"><label for="email">Email</label><input id="email" type="email" autocomplete="email"></div>
    <div style="margin-bottom:12px"><label for="password">Password (6+ characters)</label><input id="password" type="password" autocomplete="current-password"></div>
    <div class="row"><button class="primary" id="btnLogin">Log in</button><button id="btnSignup">Create account</button></div>
    <div class="msg" id="authMsg"></div>`;
  document.querySelector('main').prepend(sec);

  const say = (m, ok) => { $('authMsg').textContent = m || ''; $('authMsg').className = 'msg' + (ok ? ' ok' : ''); };
  $('btnLogin').onclick = async () => {
    say('');
    const email = $('email').value.trim(), password = $('password').value;
    if (!email || !password) return say('Type your email and password first, then click Log in.');
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) say(error.message);
  };
  $('btnSignup').onclick = async () => {
    say('');
    const email = $('email').value.trim(), password = $('password').value;
    if (!email || !password) return say('Type your email and a password (6+ characters) first, then click Create account.');
    if (password.length < 6) return say('Password must be at least 6 characters.');
    const { data, error } = await db.auth.signUp({ email, password });
    if (error) return say(error.message);
    if (!data.session) say('Account created. Check your email to confirm, then log in.', true);
  };
  document.querySelectorAll('[data-logout]').forEach(b => b.onclick = () => db.auth.signOut());

  let lastUid = null;
  function handle(session) {
    const user = session ? session.user : null;
    $('authView').classList.toggle('hidden', !!user);
    $('appView').classList.toggle('hidden', !user);
    if (user && user.id !== lastUid) { lastUid = user.id; window.currentUser = user; onReady(user); }
    if (!user) lastUid = null;
  }
  db.auth.onAuthStateChange((_e, s) => { handle(s); });
  db.auth.getSession().then(({ data }) => handle(data.session));
}
