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
function monthStart(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }

// Tax rate for one month: the starting rate, then each change applies from its month onward
function taxFor(p, m) {
  let rate = Number(p.tax_rate) || 0;
  const ch = (Array.isArray(p.tax_changes) ? p.tax_changes : [])
    .filter(c => c && c.from && c.rate !== '' && c.rate != null && !isNaN(Number(c.rate)))
    .map(c => ({ d: monthStart(new Date(c.from + 'T00:00')), r: Number(c.rate) }))
    .sort((a, b) => a.d - b.d);
  for (const c of ch) if (c.d <= m) rate = c.r;
  return rate;
}

// One month: yearly cost / 12, minus that month's tax, times commission %
function monthlyComm(p, m) {
  const monthly = (Number(p.cost) || 0) / 12;
  const rate = taxFor(p, m);
  const after = monthly * (1 - rate / 100);
  return { rate, monthly, after, comm: after * (Number(p.commission_pct) || 0) / 100 };
}

// Daily model: each month's commission is spread over that month's days.
const DAY = 86400000;
function dayDiff(a, b) { return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY); }
function dayStart(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }

// Commission earned from day `from` to day `to` (both inclusive)
function accrue(p, from, to) {
  if (to < from) return 0;
  let s = 0;
  for (let m = monthStart(from); m <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const first = m, last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    const a = from > first ? from : first, b = to < last ? to : last;
    const days = dayDiff(a, b) + 1, dim = last.getDate();
    if (days > 0) s += monthlyComm(p, m).comm * days / dim;
  }
  return s;
}

// Monthly model: whole calendar months, from the start month up to and including the current month
function sumMonths(p, a, b) {
  let s = 0;
  for (let d = monthStart(a); d <= monthStart(b); d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) s += monthlyComm(p, d).comm;
  return s;
}

// Both at once: top-level fields are by-day figures (start date to today); .m holds the whole-month figures
function calc(p, now) {
  const d = calcDaily(p, now), m = calcMonthly(p, now);
  return { ...d, m };
}

function calcMonthly(p, now) {
  const fx = Number(p.fx_rate) || 0;
  const today = dayStart(now || new Date());
  const start = p.start_date ? new Date(p.start_date + 'T00:00') : null;
  const end = p.end_date ? new Date(p.end_date + 'T00:00') : null;
  let done = 0, total = null, status = 'No dates', earned = 0, expected = null;
  let ref = monthStart(today);
  if (start) {
    if (start > today) { status = 'Upcoming'; ref = monthStart(start); }
    else if (end && end < today) { status = 'Ended'; done = Math.max(0, monthsBetween(start, end)); earned = done ? sumMonths(p, start, end) : 0; ref = monthStart(end); }
    else {
      // running: every month from the start month up to and including this month counts in full
      status = 'Running';
      done = monthsBetween(start, today);
      earned = sumMonths(p, start, today);
    }
    if (end) { total = Math.max(0, monthsBetween(start, end)); expected = total > 0 ? sumMonths(p, start, end) : 0; }
  }
  const cur = monthlyComm(p, ref);
  return {
    monthly: cur.monthly, after: cur.after, comm: cur.comm, rate: cur.rate, unit: 'months',
    fx, hasFx: fx > 0, pkr: cur.comm * fx, done, total, status,
    earned, earnedPkr: earned * fx,
    expected, expectedPkr: expected == null ? null : expected * fx
  };
}

function calcDaily(p, now) {
  const fx = Number(p.fx_rate) || 0;
  const today = dayStart(now || new Date());
  const start = p.start_date ? new Date(p.start_date + 'T00:00') : null;
  const end = p.end_date ? new Date(p.end_date + 'T00:00') : null;
  let done = 0, total = null, status = 'No dates', earned = 0, expected = null;
  let ref = monthStart(today);
  if (start) {
    if (start > today) { status = 'Upcoming'; ref = monthStart(start); }
    else if (end && end < today) { status = 'Ended'; done = dayDiff(start, end) + 1; earned = accrue(p, start, end); ref = monthStart(end); }
    else { status = 'Running'; done = dayDiff(start, today) + 1; earned = accrue(p, start, today); }
    if (end) { total = Math.max(0, dayDiff(start, end) + 1); expected = accrue(p, start, end); }
  }
  const cur = monthlyComm(p, ref);
  return {
    monthly: cur.monthly, after: cur.after, comm: cur.comm, rate: cur.rate, unit: 'days',
    fx, hasFx: fx > 0, pkr: cur.comm * fx, done, total, status,
    earned, earnedPkr: earned * fx,
    expected, expectedPkr: expected == null ? null : expected * fx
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
    <p style="color:var(--muted)">Private tracker. Log in to see your projects on any device.</p>
    <div style="margin-bottom:10px"><label for="email">Email</label><input id="email" type="email" autocomplete="email"></div>
    <div style="margin-bottom:12px"><label for="password">Password (6+ characters)</label><input id="password" type="password" autocomplete="current-password"></div>
    <div class="row"><button class="primary" id="btnLogin">Log in</button></div>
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
  document.querySelectorAll('[data-logout]').forEach(b => b.onclick = () => db.auth.signOut());

  let lastUid = null;
  function handle(session) {
    const user = session ? session.user : null;
    document.querySelectorAll('[data-user]').forEach(el => el.textContent = user ? 'Signed in as ' + user.email : '');
    $('authView').classList.toggle('hidden', !!user);
    $('appView').classList.toggle('hidden', !user);
    if (user && user.id !== lastUid) { lastUid = user.id; window.currentUser = user; onReady(user); }
    if (!user) lastUid = null;
  }
  db.auth.onAuthStateChange((_e, s) => { handle(s); });
  db.auth.getSession().then(({ data }) => handle(data.session));
}
