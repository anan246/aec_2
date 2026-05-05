const express = require('express');
const bcrypt  = require('bcryptjs');
const jwt     = require('jsonwebtoken');
const cors    = require('cors');
const path    = require('path');
const { initDB, dbAll, dbGet, dbRun } = require('./database');

const app    = express();
const PORT   = 3000;
const SECRET = 'mediremind_jwt_secret_2024';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

// ── JWT Middleware ─────────────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try { req.user = jwt.verify(token, SECRET); next(); }
  catch { res.status(401).json({ error: 'Invalid or expired token' }); }
}

// ═══════════════════════════════════════════════════════════
//  AUTH
// ═══════════════════════════════════════════════════════════
app.post('/api/register', (req, res) => {
  const { firstName, lastName, email, password, age, role, phone } = req.body;
  if (!firstName || !lastName || !email || !password)
    return res.status(400).json({ error: 'All fields are required' });
  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (dbGet('SELECT id FROM users WHERE email = ?', [email]))
    return res.status(409).json({ error: 'Email already registered' });

  const id   = 'user_' + Date.now();
  const hash = bcrypt.hashSync(password, 10);
  dbRun(`INSERT INTO users (id,firstName,lastName,email,password,age,role,phone) VALUES (?,?,?,?,?,?,?,?)`,
    [id, firstName, lastName, email, hash, age || null, role || 'Patient', phone || null]);

  const token = jwt.sign({ id, email, name: firstName + ' ' + lastName, role: role || 'Patient' }, SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id, email, name: firstName + ' ' + lastName, role: role || 'Patient' } });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const user = dbGet('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });
  const token = jwt.sign({ id: user.id, email, name: user.firstName + ' ' + user.lastName, role: user.role }, SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: user.id, email, name: user.firstName + ' ' + user.lastName, role: user.role } });
});

// ═══════════════════════════════════════════════════════════
//  PROFILE
// ═══════════════════════════════════════════════════════════
app.get('/api/profile', auth, (req, res) => {
  const user = dbGet('SELECT id,firstName,lastName,email,age,role,phone,emergName,emergPhone,medCond,allergies,createdAt FROM users WHERE id = ?', [req.user.id]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

app.put('/api/profile', auth, (req, res) => {
  const { firstName, lastName, age, role, phone, emergName, emergPhone, medCond, allergies, password } = req.body;
  if (!firstName || !lastName) return res.status(400).json({ error: 'Name is required' });
  if (password && password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const params = [firstName, lastName, age || null, role || 'Patient', phone || null,
    emergName || null, emergPhone || null, medCond || null, allergies || null];

  if (password) {
    dbRun(`UPDATE users SET firstName=?,lastName=?,age=?,role=?,phone=?,emergName=?,emergPhone=?,medCond=?,allergies=?,password=? WHERE id=?`,
      [...params, bcrypt.hashSync(password, 10), req.user.id]);
  } else {
    dbRun(`UPDATE users SET firstName=?,lastName=?,age=?,role=?,phone=?,emergName=?,emergPhone=?,medCond=?,allergies=? WHERE id=?`,
      [...params, req.user.id]);
  }
  res.json({ success: true });
});

app.delete('/api/profile', auth, (req, res) => {
  dbRun('DELETE FROM users WHERE id = ?', [req.user.id]);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  MEDICINES
// ═══════════════════════════════════════════════════════════
app.get('/api/medicines', auth, (req, res) => {
  const meds = dbAll('SELECT * FROM medicines WHERE userId = ? ORDER BY createdAt DESC', [req.user.id]);
  res.json(meds.map(m => ({ ...m, times: JSON.parse(m.times) })));
});

app.post('/api/medicines', auth, (req, res) => {
  const { name, dosage, type, times, frequency, food, startDate, endDate, stock, refill, doctor, notes } = req.body;
  if (!name || !dosage || !times?.length) return res.status(400).json({ error: 'Name, dosage and times are required' });
  const id = 'med_' + Date.now();
  dbRun(`INSERT INTO medicines (id,userId,name,dosage,type,times,frequency,food,startDate,endDate,stock,refill,doctor,notes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, req.user.id, name, dosage, type || 'Tablet', JSON.stringify(times), frequency || 'Daily',
     food || 'Any time', startDate || null, endDate || null, stock || null, refill || null, doctor || null, notes || null]);
  const med = dbGet('SELECT * FROM medicines WHERE id = ?', [id]);
  res.json({ ...med, times: JSON.parse(med.times) });
});

app.put('/api/medicines/:id', auth, (req, res) => {
  const med = dbGet('SELECT * FROM medicines WHERE id = ? AND userId = ?', [req.params.id, req.user.id]);
  if (!med) return res.status(404).json({ error: 'Medicine not found' });
  const { name, dosage, type, times, frequency, food, startDate, endDate, stock, refill, doctor, notes, status } = req.body;
  dbRun(`UPDATE medicines SET name=?,dosage=?,type=?,times=?,frequency=?,food=?,startDate=?,endDate=?,stock=?,refill=?,doctor=?,notes=?,status=? WHERE id=? AND userId=?`,
    [name ?? med.name, dosage ?? med.dosage, type ?? med.type,
     times ? JSON.stringify(times) : med.times, frequency ?? med.frequency,
     food ?? med.food, startDate ?? med.startDate, endDate ?? med.endDate,
     stock ?? med.stock, refill ?? med.refill, doctor ?? med.doctor,
     notes ?? med.notes, status ?? med.status, req.params.id, req.user.id]);
  const updated = dbGet('SELECT * FROM medicines WHERE id = ?', [req.params.id]);
  res.json({ ...updated, times: JSON.parse(updated.times) });
});

app.delete('/api/medicines/:id', auth, (req, res) => {
  dbRun('DELETE FROM medicines WHERE id = ? AND userId = ?', [req.params.id, req.user.id]);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  DOSE LOG
// ═══════════════════════════════════════════════════════════
app.get('/api/log', auth, (req, res) => {
  const { date, days } = req.query;
  let rows;
  if (date) {
    rows = dbAll('SELECT * FROM dose_log WHERE userId = ? AND date = ? ORDER BY scheduledTime', [req.user.id, date]);
  } else if (days) {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - parseInt(days));
    rows = dbAll('SELECT * FROM dose_log WHERE userId = ? AND date >= ? ORDER BY date DESC, scheduledTime',
      [req.user.id, cutoff.toISOString().split('T')[0]]);
  } else {
    rows = dbAll('SELECT * FROM dose_log WHERE userId = ? ORDER BY date DESC, scheduledTime', [req.user.id]);
  }
  res.json(rows);
});

app.post('/api/log', auth, (req, res) => {
  const { medicineId, scheduledTime, date, status } = req.body;
  if (!medicineId || !scheduledTime || !date || !status)
    return res.status(400).json({ error: 'All fields required' });

  const existing = dbGet('SELECT id FROM dose_log WHERE userId=? AND medicineId=? AND scheduledTime=? AND date=?',
    [req.user.id, medicineId, scheduledTime, date]);
  if (existing) {
    dbRun('UPDATE dose_log SET status=?, recordedAt=datetime("now") WHERE userId=? AND medicineId=? AND scheduledTime=? AND date=?',
      [status, req.user.id, medicineId, scheduledTime, date]);
  } else {
    dbRun('INSERT INTO dose_log (userId,medicineId,scheduledTime,date,status) VALUES (?,?,?,?,?)',
      [req.user.id, medicineId, scheduledTime, date, status]);
  }
  res.json({ success: true });
});

app.get('/api/adherence', auth, (req, res) => {
  const days = parseInt(req.query.days) || 7;
  const meds = dbAll('SELECT * FROM medicines WHERE userId = ? AND status = ?', [req.user.id, 'active']);
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - days);
  const logs = dbAll('SELECT * FROM dose_log WHERE userId = ? AND date >= ?',
    [req.user.id, cutoff.toISOString().split('T')[0]]);

  const logMap = {};
  logs.forEach(l => {
    if (!logMap[l.date]) logMap[l.date] = {};
    if (!logMap[l.date][l.medicineId]) logMap[l.date][l.medicineId] = {};
    logMap[l.date][l.medicineId][l.scheduledTime] = l.status;
  });

  let total = 0, taken = 0;
  const daily = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const date = d.toISOString().split('T')[0];
    let dt = 0, dtot = 0;
    meds.forEach(m => {
      JSON.parse(m.times).forEach(t => {
        dtot++; total++;
        if (logMap[date]?.[m.id]?.[t] === 'taken') { dt++; taken++; }
      });
    });
    daily.push({ date, adherence: dtot === 0 ? 100 : Math.round(dt / dtot * 100) });
  }
  res.json({ overall: total === 0 ? 100 : Math.round(taken / total * 100), daily, total, taken, missed: total - taken });
});

// ═══════════════════════════════════════════════════════════
//  NOTIF PREFS
// ═══════════════════════════════════════════════════════════
app.get('/api/notif-prefs', auth, (req, res) => {
  res.json(dbGet('SELECT * FROM notif_prefs WHERE userId = ?', [req.user.id]) || { sound: 1, browser: 1, repeat: 1, repeatInterval: 5 });
});

app.put('/api/notif-prefs', auth, (req, res) => {
  const { sound, browser, repeat, repeatInterval } = req.body;
  const existing = dbGet('SELECT userId FROM notif_prefs WHERE userId = ?', [req.user.id]);
  if (existing) {
    dbRun('UPDATE notif_prefs SET sound=?,browser=?,repeat=?,repeatInterval=? WHERE userId=?',
      [sound ? 1 : 0, browser ? 1 : 0, repeat ? 1 : 0, repeatInterval || 5, req.user.id]);
  } else {
    dbRun('INSERT INTO notif_prefs (userId,sound,browser,repeat,repeatInterval) VALUES (?,?,?,?,?)',
      [req.user.id, sound ? 1 : 0, browser ? 1 : 0, repeat ? 1 : 0, repeatInterval || 5]);
  }
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  CAREGIVERS
// ═══════════════════════════════════════════════════════════
app.get('/api/caregivers', auth, (req, res) => {
  res.json(dbAll('SELECT caregiverEmail, addedAt FROM caregivers WHERE userId = ?', [req.user.id]));
});

app.post('/api/caregivers', auth, (req, res) => {
  const { caregiverEmail } = req.body;
  if (!caregiverEmail) return res.status(400).json({ error: 'Email required' });
  try {
    dbRun('INSERT INTO caregivers (userId, caregiverEmail) VALUES (?, ?)', [req.user.id, caregiverEmail]);
    res.json({ success: true });
  } catch { res.status(409).json({ error: 'Caregiver already added' }); }
});

app.delete('/api/caregivers/:email', auth, (req, res) => {
  dbRun('DELETE FROM caregivers WHERE userId = ? AND caregiverEmail = ?', [req.user.id, req.params.email]);
  res.json({ success: true });
});

// ═══════════════════════════════════════════════════════════
//  ADMIN — view all DB data (local only)
// ═══════════════════════════════════════════════════════════
app.get('/api/admin/data', (req, res) => {
  const users     = dbAll('SELECT id,firstName,lastName,email,age,role,phone,createdAt FROM users');
  const medicines = dbAll('SELECT * FROM medicines');
  const doseLog   = dbAll('SELECT * FROM dose_log ORDER BY date DESC, scheduledTime');
  const caregivers= dbAll('SELECT * FROM caregivers');
  const notifPrefs= dbAll('SELECT * FROM notif_prefs');
  res.json({ users, medicines: medicines.map(m=>({...m,times:JSON.parse(m.times)})), doseLog, caregivers, notifPrefs });
});

// ── Catch-all ─────────────────────────────────────────────────
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'index.html')));

// ── Start ─────────────────────────────────────────────────────
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n💊 MediRemind running at http://localhost:${PORT}`);
    console.log(`   Demo login: demo@medi.com / demo123\n`);
  });
}).catch(err => { console.error('DB init failed:', err); process.exit(1); });
