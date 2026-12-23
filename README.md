# Gram Arogya — Rural Healthcare Appointment System (SDG 3)

A full-stack React 18 + Node.js (Express) + MySQL 8.0 application for rural clinic discovery, appointment booking, clinic staff review, administration, and preventive health information.

## Monorepo Layout

```text
gram-arogya/
├── backend/                    # Express API + mysql2 + scrypt auth + security middleware
│   ├── middleware/
│   │   └── validate.js         # Request param & body validation middleware
│   ├── routes/                 # auth, clinics, doctors, slots, appointments, health
│   ├── scripts/
│   │   └── seed-users.js       # Seeds demo Admin, Clinic Staff & Patient accounts
│   ├── .env.example            # Required environment variables template
│   ├── auth.js                 # scrypt hashing & HMAC-SHA256 Bearer tokens
│   ├── db.js                   # mysql2 promise connection pool (DB_HOST=127.0.0.1)
│   ├── package.json
│   └── server.js               # Express entry point (helmet, cors, rate-limit, API + prod SPA)
├── frontend/                   # Vite + React 18 + React Router v6 SPA
│   ├── src/
│   │   ├── components/         # Layout, ProtectedRoute, ClinicCard, StatusBadge, etc.
│   │   ├── context/            # AuthContext, LanguageContext
│   │   ├── lib/                # api.js (fetch wrapper), validation.js, clinicFilters.js
│   │   ├── locales/            # translations.json (en, kn, hi)
│   │   ├── pages/              # Home, Clinics, ClinicDetails, Book, Appointments, Staff, Admin, Health, Login
│   │   ├── styles/             # Ported responsive off-white + muted teal stylesheet
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js          # Proxies /api to http://localhost:3000 in development
└── sql/
    ├── mysql_schema.sql        # MySQL 8.0+ database & 12-table schema with CHECK constraints
    ├── seed.sql                # Idempotent seed data (languages, clinics, services, doctors, slots, health topics)
    └── reset.sql               # Drops and recreates gram_arogya for a clean demo reset
```

## 1. Database Setup (MySQL Workbench 8.0 CE)

All SQL scripts run directly from **MySQL Workbench 8.0 CE** without command-line SQL steps:

1. Open **MySQL Workbench 8.0 CE** and connect to your local MySQL 8.0 server (`127.0.0.1:3306`).
2. **Create schema**: `File > Open SQL Script...` → select `sql/mysql_schema.sql` → click the lightning-bolt **Execute** button.
3. **Load seed data**: `File > Open SQL Script...` → select `sql/seed.sql` → click **Execute**.
4. *(Optional clean reset)*: To wipe and rebuild the database from scratch for a demo, run `sql/reset.sql`, then re-run `sql/mysql_schema.sql`, `sql/seed.sql`, and `npm run seed:users`.

## 2. Backend Setup (`backend/`)

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Edit `backend/.env` and set your MySQL password and a strong random `AUTH_SECRET` (the server fails fast at startup if `AUTH_SECRET` is missing):

```env
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=gram_arogya
AUTH_SECRET=replace_with_a_long_random_secret_string
CORS_ORIGIN=http://localhost:5173
```

Seed the demo user accounts (hashes passwords with `scrypt`, never stored as plain SQL hashes):

```powershell
npm run seed:users
```

### Demo Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@gramarogya.org` | `Password@123` |
| **Clinic Staff** | `staff@gramarogya.org` | `Password@123` |
| **Patient** | `patient@gramarogya.org` | `Password@123` |

Start the backend API server:

```powershell
npm run dev
```

Verify database connectivity at `http://localhost:3000/api/ping`.

## 3. Frontend Setup (`frontend/`)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://localhost:3000`.

## 4. Production Build

Build the React SPA and serve it from Express:

```powershell
cd frontend
npm run build

cd ..\backend
$env:NODE_ENV="production"
npm start
```

In production mode (`NODE_ENV=production`), Express serves `frontend/dist` and handles SPA routing automatically.

## Features & Rules Preserved

- **Multi-language UI**: English (`en`), Kannada (`kn`), and Hindi (`hi`) via `LanguageContext`, persisted in `localStorage` and synced to the user's profile when logged in.
- **Role-based access control**:
  - Public: Home, Find Clinics (with grouped location/service/clinic autocomplete and Hubballi/Hubli normalization), Clinic Details, Book Appointment, Health Information + Emergency Contacts (`108`, `112`, `104`).
  - Patient: My Appointments (Upcoming, History, Notifications, Profile), Cancel & Reschedule.
  - Clinic Staff: Approve/Reject requests (rejection requires a reason), Manage Doctors (CRUD), Manage Time Slots (CRUD; `Booked` slots are locked).
  - Admin: Manage User Roles, Manage Clinics & Services, Manage Health Topics, plus Staff permissions.
- **Transactional Slot Integrity**: `POST /api/appointments` row-locks the slot (`SELECT ... FOR UPDATE`), starts all requests as `Pending`, and marks the slot `Booked`. Rejecting, cancelling, or rescheduling automatically releases the slot back to `Free` and sends a notification.
