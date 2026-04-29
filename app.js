// ═══════════════════════════════════════════════════════════
//  MEDICINE REMINDER SYSTEM — Frontend Core (API-backed)
// ═══════════════════════════════════════════════════════════

const API = 'http://localhost:3000/api';

// ── Token / Session ───────────────────────────────────────────
function getToken()           { return localStorage.getItem('mr_token'); }
function setToken(t)          { localStorage.setItem('mr_token', t); }
function clearToken()         { localStorage.removeItem('mr_token'); localStorage.removeItem('mr_user'); }
function currentUser()        { try { return JSON.parse(localStorage.getItem('mr_user')); } catch { return null; } }
function setCurrentUser(u)    { localStorage.setItem('mr_user', JSON.stringify(u)); }
function requireAuth()        { if (!getToken() || !currentUser()) location.href = 'index.html'; }
function logout()             { clearToken(); location.href = 'index.html'; }

// ── API fetch helper ──────────────────────────────────────────
async function apiFetch(path, options = {}) {
  const token = getToken();
  const res = await fetch(API + path, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// ── Auth API ──────────────────────────────────────────────────
async function apiLogin(email, password) {
  const data = await apiFetch('/login', { method: 'POST', body: { email, password } });
  setToken(data.token);
  setCurrentUser(data.user);
  return data.user;
}

async function apiRegister(payload) {
  const data = await apiFetch('/register', { method: 'POST', body: payload });
  setToken(data.token);
  setCurrentUser(data.user);
  return data.user;
}

// ── Medicines API ─────────────────────────────────────────────
async function getMedicines()         { return apiFetch('/medicines'); }
async function addMedicine(med)       { return apiFetch('/medicines', { method: 'POST', body: med }); }
async function updateMedicine(id, u)  { return apiFetch('/medicines/' + id, { method: 'PUT', body: u }); }
async function deleteMedicine(id)     { return apiFetch('/medicines/' + id, { method: 'DELETE' }); }

// ── Dose Log API ──────────────────────────────────────────────
async function getLog(date)           { return apiFetch('/log' + (date ? '?date=' + date : '')); }
async function getLogDays(days)       { return apiFetch('/log?days=' + days); }
async function logDose(medicineId, scheduledTime, status, date) {
  return apiFetch('/log', { method: 'POST', body: { medicineId, scheduledTime, date: date || todayStr(), status } });
}

// ── Adherence API ─────────────────────────────────────────────
async function getAdherence(days = 7) { return apiFetch('/adherence?days=' + days); }

// ── Profile API ───────────────────────────────────────────────
async function getProfile()           { return apiFetch('/profile'); }
async function updateProfile(data)    { return apiFetch('/profile', { method: 'PUT', body: data }); }
async function deleteProfile()        { return apiFetch('/profile', { method: 'DELETE' }); }

// ── Notif Prefs API ───────────────────────────────────────────
async function getNotifPrefs()        { return apiFetch('/notif-prefs'); }
async function saveNotifPrefsAPI(d)   { return apiFetch('/notif-prefs', { method: 'PUT', body: d }); }

// ── Caregivers API ────────────────────────────────────────────
async function getCaregivers()        { return apiFetch('/caregivers'); }
async function addCaregiver(email)    { return apiFetch('/caregivers', { method: 'POST', body: { caregiverEmail: email } }); }
async function removeCaregiver(email) { return apiFetch('/caregivers/' + encodeURIComponent(email), { method: 'DELETE' }); }

// ── Date / Time helpers ───────────────────────────────────────
function todayStr()  { return new Date().toISOString().split('T')[0]; }
function nowHHMM()   { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
function pad(n)      { return String(n).padStart(2, '0'); }
function fmtDate(d)  { return new Date(d + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); }
function fmtTime(t)  {
  const [h, m] = t.split(':').map(Number);
  return ((h % 12) || 12) + ':' + pad(m) + ' ' + (h >= 12 ? 'PM' : 'AM');
}
function minutesSinceMidnight(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
function last7Days() {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    return d.toISOString().split('T')[0];
  });
}

// ── Snooze (kept in localStorage — ephemeral) ─────────────────
function getSnoozes()          { return JSON.parse(localStorage.getItem('mr_snoozes') || '{}'); }
function setSnooze(key, until) { const s = getSnoozes(); s[key] = until; localStorage.setItem('mr_snoozes', JSON.stringify(s)); }
function clearSnooze(key)      { const s = getSnoozes(); delete s[key]; localStorage.setItem('mr_snoozes', JSON.stringify(s)); }

// ── Build today's schedule from medicines + log rows ──────────
function buildTodaySchedule(meds, logRows) {
  const now = minutesSinceMidnight(nowHHMM());
  const logMap = {};
  logRows.forEach(l => { logMap[l.medicineId + '_' + l.scheduledTime] = l.status; });

  const items = [];
  meds.filter(m => m.status === 'active').forEach(med => {
    (med.times || []).forEach(t => {
      const key = med.id + '_' + t;
      const status = logMap[key] || (minutesSinceMidnight(t) < now ? 'missed' : 'upcoming');
      items.push({ med, time: t, status, mins: minutesSinceMidnight(t) });
    });
  });
  return items.sort((a, b) => a.mins - b.mins);
}

// ── Get due reminders from schedule ──────────────────────────
function getDueFromSchedule(schedule) {
  const now = minutesSinceMidnight(nowHHMM());
  const snoozes = getSnoozes();
  return schedule.filter(s => {
    if (s.status === 'taken') return false;
    const key = s.med.id + '_' + s.time + '_' + todayStr();
    const snoozedUntil = snoozes[key];
    if (snoozedUntil && now < snoozedUntil) return false;
    const diff = now - s.mins;
    if (diff >= 0 && diff <= 60) { s.key = key; s.overdue = diff > 5; return true; }
    return false;
  });
}

// ── Toast notifications ───────────────────────────────────────
function showToast(title, msg, type = 'info', duration = 5000) {
  const icons = { info: '💊', warning: '⏰', danger: '🚨', success: '✅' };
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast toast-' + type;
  toast.innerHTML = `
    <span class="toast-icon">${icons[type]}</span>
    <div class="toast-body">
      <div class="toast-title">${title}</div>
      ${msg ? `<div class="toast-msg">${msg}</div>` : ''}
    </div>
    <button class="toast-close" onclick="this.parentElement.remove()">✕</button>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease forwards';
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ── Audio beep ────────────────────────────────────────────────
function playBeep(times = 1) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    let t = ctx.currentTime;
    for (let i = 0; i < times; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.frequency.value = 880; osc.type = 'sine';
      gain.gain.setValueAtTime(0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.start(t); osc.stop(t + 0.3);
      t += 0.45;
    }
  } catch (e) {}
}

// ── Browser notification ──────────────────────────────────────
function requestNotifPermission() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
function sendBrowserNotif(title, body) {
  if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body });
}

// ── Reminder engine ───────────────────────────────────────────
let _reminderInterval = null;
function startReminderEngine() {
  if (_reminderInterval) return;
  _reminderInterval = setInterval(async () => {
    if (!getToken()) return;
    try {
      const [meds, logRows] = await Promise.all([getMedicines(), getLog(todayStr())]);
      const schedule = buildTodaySchedule(meds, logRows);
      const due = getDueFromSchedule(schedule);

      due.forEach(({ med, time, overdue }) => {
        const title = overdue ? '⚠️ Missed Dose!' : '💊 Time for Medicine!';
        const body  = `${med.name} — ${med.dosage} at ${fmtTime(time)}`;
        showToast(title, body, overdue ? 'danger' : 'warning', 8000);
        playBeep(overdue ? 2 : 1);
        sendBrowserNotif(title, body);
      });

      const badge = document.getElementById('reminderBadge');
      if (badge) { badge.textContent = due.length; badge.style.display = due.length > 0 ? 'inline-block' : 'none'; }
    } catch (e) {}
  }, 30000);
}

// ── Real-time clock ───────────────────────────────────────────
function startClock(elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  const tick = () => { el.textContent = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  tick(); setInterval(tick, 1000);
}

// ── DOMContentLoaded ─────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const page = location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sidebar nav a').forEach(a => {
    if (a.getAttribute('href') === page) a.classList.add('active');
  });
  document.getElementById('logoutBtn')?.addEventListener('click', e => { e.preventDefault(); logout(); });
  requestNotifPermission();
  startReminderEngine();
  startClock('liveClock');

  const u = currentUser();
  if (u) {
    const initials = u.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
    const el = id => document.getElementById(id);
    if (el('sidebarInitials')) el('sidebarInitials').textContent = initials;
    if (el('sidebarName'))     el('sidebarName').textContent = u.name;
    if (el('sidebarRole'))     el('sidebarRole').textContent = u.role || 'Patient';
  }
});
