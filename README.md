# 💊 MediRemind — Medicine Reminder System

A smart, user-friendly **Medicine Reminder System** built with **Node.js + Express + SQL.js** backend and a clean HTML/CSS/JS frontend.

## 🌐 Live Demo
> Deployed on Vercel — [https://aec-anan246.vercel.app](https://aec-anan246.vercel.app)

**Demo Login:**
- Email: `demo@medi.com`
- Password: `demo123`

---

## ✨ Features

- 🔐 User Registration & Login (JWT Auth)
- 💊 Add / Edit / Delete Medicines with multiple reminder times
- ⏰ Real-time Reminder Alerts (visual + audio + browser notifications)
- 💤 Snooze reminders (5 / 10 / 15 / 30 minutes)
- ✅ Mark doses as Taken / Missed
- 📊 Dashboard with 7-day adherence charts
- 📋 Full history & dose log with filters
- 📦 Stock tracking with low-stock alerts
- 👨‍👩‍👧 Caregiver / Multi-user support
- 🔔 Notification preferences
- 👤 Full profile management

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Backend | Node.js, Express.js |
| Database | SQL.js (SQLite in JS) |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Charts | Chart.js |
| Deploy | Vercel |

---

## 🚀 Run Locally

```bash
# 1. Clone the repo
git clone https://github.com/anan246/AEC.git
cd AEC

# 2. Install dependencies
npm install

# 3. Start the server
node server.js

# 4. Open in browser
# http://localhost:3000
```

---

## 📁 Project Structure

```
AEC/
├── index.html        # Login / Register
├── dashboard.html    # Main dashboard
├── medicines.html    # Medicine management
├── reminders.html    # Active reminders
├── history.html      # History & reports
├── profile.html      # User profile
├── style.css         # Stylesheet
├── app.js            # Frontend API logic
├── server.js         # Express backend
├── database.js       # SQL.js database setup
├── package.json
└── vercel.json       # Vercel config
```

---

## 📜 License
MIT
