# HR Employee Management System

A full-stack Mini HR & Employee Management System built with **React**, **Node.js / Express** and **PostgreSQL**. An administrator can manage employees, departments, attendance and leave requests, and view HR reports. HR and employee accounts are also supported with role-based access.

## Table of contents

1. [Interface](#interface)
2. [Tech stack](#tech-stack)
3. [Features](#features)
4. [Architecture](#architecture)
5. [Project structure](#project-structure)
6. [Setup and run locally](#setup-and-run-locally)
7. [Environment variables](#environment-variables)
8. [Database design](#database-design)
9. [Roles and access](#roles-and-access)
10. [API documentation](#api-documentation)
11. [Business rules](#business-rules)
12. [Design decisions and known limitations](#design-decisions-and-known-limitations)

## Interface

These screenshots show the HR workspace with fictional employee and attendance records. The available pages and actions depend on the signed-in user's [role](#roles-and-access).

![HR sign-in page with an employee directory illustration and email and password fields](screenshots/login.png)

![Administrator dashboard with workforce metrics, an attendance calendar, and a profile sidebar](screenshots/dashboard.png)

The administrator dashboard shows headcount, departments, today's attendance in IST, pending leave, and recently added employees. Select a date in the attendance calendar to open that day's records.

![Reports page with date filters, charts for headcount, attendance and leave, and a CSV export button](screenshots/reports.png)

Administrators can filter reports by date, review attendance and leave totals, and export employee records as CSV.

<details>
<summary>Employee directory</summary>

![Employee directory with search, department and status filters, and administrator account actions](screenshots/employees.png)

Search by name, email, or employee ID, filter by department, designation, or status, and open a record to view its profile.

</details>

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, React Router, Axios, Vite, plain CSS (light and dark theme) |
| Backend | Node.js, Express 5 |
| Database | PostgreSQL (`pg` driver, parameterized SQL, no ORM) |
| Authentication | JWT (HS256, 1 hour expiry), bcrypt password hashing |

## Features

- **Authentication and dashboard:** email and password login, JWT, logout, protected routes, dashboard cards (total employees, total departments, present today, pending leave requests) and recently added employees.
- **Employees:** add, edit, delete (blocked when history exists), profile page, search by name, email or employee ID, filter by department and designation, sort, paginate, active/inactive status.
- **Departments:** create, edit, delete (blocked when employees are assigned), employee count per department, search by name.
- **Attendance:** mark attendance (present, absent, half day, leave), daily records, filter by date, search by employee name or ID, per-employee history, summary counts. One record per employee per day.
- **Leave:** apply on behalf of an employee, approve or reject, filter by employee, status and date, leave history, summary counts, automatic leave-day calculation. Overlapping requests are rejected.
- **Reports:** employees by department, active/inactive summary, daily attendance, leave summary, joining records, charts, date filters, CSV export of employees.
- **UI:** responsive layout with sidebar navigation, reusable table and form components, client-side validation, success and error notifications, loading indicators, delete confirmation dialogs and empty states.
- **Extras:** admin, HR and employee roles, self clock-in and clock-out, account approval workflow, profile photo upload, dark mode.

## Architecture

```
React (Vite, port 5173)
   |  Axios, /api proxy, Authorization: Bearer <JWT>
   v
Express API (port 3000)
   |  authenticate (verify JWT, load user)  ->  authorize(roles)  ->  route handler
   |  input validation helpers, centralized error handler
   v
PostgreSQL (pg connection pool, parameterized queries)
```

Request flow: the browser sends a request to `/api/...`. Vite proxies it to Express in development. The `authenticate` middleware verifies the token and checks the account is still active, `authorize(...)` checks the role, the route validates input and runs a parameterized SQL query, and errors fall through to one central error handler that maps PostgreSQL error codes to HTTP status codes (for example `23505` unique violation becomes 409).

## Project structure

```
backend/
  src/
    app.js              Express app, middleware order, route mounting, error handler
    server.js           Starts the server
    db.js               PostgreSQL pool
    credentials.js      Password generation, hashing and encrypted storage
    record-id.js        Accepts numeric id or UUID in URLs
    create-admin.js     One-time admin seed script
    middleware/         authenticate.js, authorize.js
    routes/             auth, employees, attendance, leaves, reports, hr, approvals, ...
    controllers/        departments.js
    modals/             SQL schema files and initialize.js (fresh database setup)
database/migrations/    Numbered SQL migrations for existing databases
frontend/
  src/                  React pages and components (main.jsx holds routes and layout)
screenshots/            UI screenshots used in this README
```

## Setup and run locally

### Prerequisites

- Node.js 22 or newer (Node 24 recommended)
- PostgreSQL 14 or newer, including the `btree_gist` extension (part of the standard contrib package)

Run all commands from the repository root unless stated otherwise.

### 1. Install dependencies

```bash
npm --prefix backend ci
npm --prefix frontend ci
```

### 2. Create the database

```bash
psql -U postgres -c 'CREATE DATABASE "HR_Employee";'
```

### 3. Configure the backend

Copy `backend/.env.example` to `backend/.env` and fill in the values:

```bash
cp backend/.env.example backend/.env        # Windows PowerShell: Copy-Item backend/.env.example backend/.env
```

Generate two random secrets (run the command twice) and paste one into `JWT_SECRET` and the other into `PASSWORD_VAULT_KEY`:

```bash
node -p "require('node:crypto').randomBytes(32).toString('hex')"
```

Also set `PGPASSWORD` (and `PGUSER`, `PGHOST`, `PGPORT`, `PGDATABASE` if yours differ). See [Environment variables](#environment-variables).

### 4. Create the tables

```bash
cd backend
node --env-file=.env src/modals/initialize.js
```

The role used must be allowed to run `CREATE EXTENSION btree_gist`. The schema is created inside one transaction, so a failure leaves the database unchanged.

### 5. Create the first admin account (once)

Still inside `backend/`, use a password of 12 to 72 characters.

Bash:

```bash
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='ChooseAStrongPassword1' node --env-file=.env src/create-admin.js
```

PowerShell:

```powershell
$env:ADMIN_EMAIL="admin@example.com"; $env:ADMIN_PASSWORD="ChooseAStrongPassword1"
node --env-file=.env src/create-admin.js
Remove-Item Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD
```

### 6. Start the app

Open two terminals at the repository root:

```bash
npm --prefix backend run dev      # API on http://127.0.0.1:3000
npm --prefix frontend run dev     # UI on  http://127.0.0.1:5173
```

Open **http://127.0.0.1:5173** and sign in with the admin account from step 5.

If the API runs on a different port, set `HR_API_TARGET` (for example `http://127.0.0.1:4000`) in the shell that starts the frontend.

### Production build

```bash
npm --prefix frontend run build      # output in frontend/dist
npm --prefix frontend run preview    # preview locally with the API running
```

### Upgrading an existing database

Apply the files in `database/migrations/` in number order (`001` to `010`). `007_add_account_roles.sql` keeps existing admin sign-ins working.

## Environment variables

Defined in `backend/.env` (template: `backend/.env.example`). The `.env` file is git-ignored.

| Variable | Purpose |
| --- | --- |
| `PORT` | API port (default 3000) |
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | PostgreSQL connection |
| `JWT_SECRET` | Secret used to sign tokens (required, the server will not start without it) |
| `PASSWORD_VAULT_KEY` | 64 hex characters (32 bytes). Used to encrypt generated passwords so an admin can reveal them. Keep the same value across restarts |

## Database design

Main tables (all have `id`, a `uid` UUID, `created_at` and `updated_at`):

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `users` | Login accounts for admin, HR and employee roles | unique email (case-insensitive), role check, `employee_id` links an employee account, `credential_version` for session revocation |
| `departments` | Departments | unique name, status check |
| `employees` | Employee master records | unique `employee_code`, unique email (case-insensitive), `salary >= 0`, birth date not after joining date, FK to departments (`ON DELETE RESTRICT`) |
| `attendance` | One row per staff member per day | `UNIQUE (employee_id, attendance_date)`, status check, FK to employees |
| `leave_requests` | Leave applications | date order check, generated `leave_days` column, `EXCLUDE USING gist` constraint that blocks overlapping date ranges per staff member, status check |
| `account_requests` | Pending requests to create employee or HR accounts | `jsonb` payload, status check |

Relationships: one department has many employees; one employee has many attendance records and many leave requests; one employee has at most one user account.

## Roles and access

| Role | Permissions |
| --- | --- |
| Admin | Everything: dashboard, reports, employees, departments, attendance, leave decisions, HR and employee accounts, password generation, account approvals |
| HR | Manage employees, attendance and leave of their own department, request HR accounts, clock in and out, apply for own leave |
| Employee | Browse employee records, edit own profile, apply for and view own leave, clock in and out, request new employee accounts |

Employee and HR accounts receive a generated password when the account is created. Sign-in always verifies the bcrypt hash. Account requests from HR or employees are created as `pending` and only an admin (or the HR of that department, for employee requests) can approve them.

## API documentation

Base URL: `http://127.0.0.1:3000/api`. Send and receive JSON. Protected routes need `Authorization: Bearer <token>`. Dates use `YYYY-MM-DD`. Resource IDs in URLs accept either the numeric `id` or the UUID `uid`.

### Common status codes

| Code | Meaning |
| --- | --- |
| 200 / 201 / 204 | Success, created, deleted |
| 202 | Request accepted for approval |
| 400 | Validation error |
| 401 | Missing, invalid or expired token, or wrong credentials |
| 403 | Role not allowed |
| 404 | Record or route not found |
| 409 | Conflict (duplicate, overlap, record has history, already decided) |
| 500 | Server error |

### Authentication

| Method | Endpoint | Access | Body or query |
| --- | --- | --- | --- |
| POST | `/auth/login` | Public | `email`, `password`. Returns `token` and `user` |

Logout is client-side: the frontend deletes the stored token.

### Dashboard and reports (admin only)

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/dashboard` | Total employees, total departments, present today (IST), pending leave, recent employees |
| GET | `/reports/summary` | Employees by department, active/inactive counts, daily attendance, leave status counts, joining records. Optional `from`, `to` |
| GET | `/reports/employees.csv` | CSV export of employees. Optional `from`, `to` (joining date) |

### Departments

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/departments` | All roles | List with employee count. Optional `search`. `?catalog=true` returns names and IDs only |
| POST | `/departments` | Admin | `name`, optional `description`, `status` |
| PUT | `/departments/:id` | Admin | `name`, `status`, optional `description` |
| DELETE | `/departments/:id` | Admin | 409 if employees or HR accounts are assigned |

### Employees

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/employees` | All roles | Query: `search` (name, email, employee ID), `department_id`, `designation`, `status`, `page` (default 1), `limit` (default 20, max 100), `sort`, `order`. Returns `{ total, data, page, limit, totalPages }` |
| POST | `/employees` | Admin (direct), employee (creates approval request) | Required: `employee_code`, `full_name`, `email`, `date_of_joining`, `department_id`, `designation`, `salary`. Optional: `phone`, `gender`, `date_of_birth`, `address`, `status` |
| GET | `/employees/:id` | All roles (HR limited to own department) | Employee profile |
| PUT | `/employees/:id` | Admin, HR | Full employee payload |
| DELETE | `/employees/:id` | Admin | 409 if attendance or leave history exists (set status to inactive instead) |

Sortable fields: `id`, `employee_code`, `full_name`, `email`, `designation`, `date_of_joining`, and `created_at`. Admins and HR can also sort by `salary`. Employee accounts receive directory fields only in list responses and coworker profiles. Their own individual record still includes salary, date of birth, phone, and address. HR can access full employee records within their assigned department.

### Attendance

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/attendance` | Admin, HR | `employee_id`, `attendance_date`, `status`, optional `check_in_time`, `check_out_time`, `remarks`. 409 if a record already exists for that day |
| GET | `/attendance` | Admin, HR | Query: `date`, `from`, `to`, `employee_id`, `search`. Returns `{ data, summary }`. Use `employee_id` for one employee's history |
| GET | `/attendance/:id` | Admin, HR | Single record |
| PUT | `/attendance/:id` | Admin, HR | Update a record |
| GET | `/attendance/me` | HR, employee | Own record for today (IST) |
| POST | `/attendance/me` | HR, employee | `action`: `clock_in` or `clock_out` |

Attendance statuses: `present`, `absent`, `half_day`, `leave`.

### Leave

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| POST | `/leaves` | All roles | `leave_type` (`casual`, `sick`, `earned`), `start_date`, `end_date`, `reason`, plus `employee_id` when an admin or HR applies on behalf. Employees can only apply for themselves |
| GET | `/leaves` | All roles | Query: `employee_id`, `status`, `from`, `to`. Returns `{ data, summary }`. Employees see only their own |
| PUT | `/leaves/:id` | Admin, HR | Edit a pending request |
| PUT | `/leaves/:id/status` | Admin, HR | `status` (`approved` or `rejected`), optional `admin_remarks`. A request can be decided once |

### Accounts, approvals and profiles

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| GET | `/hr` | Admin, HR | HR directory |
| POST | `/hr` | Admin (creates), HR (creates approval request) | `full_name`, `email`, `department_id`, optional `is_active` |
| PUT, DELETE | `/hr/:uid` | Admin | Update or delete an HR account |
| GET, POST | `/hr/:uid/password` | Admin | Reveal or regenerate an HR password |
| GET, POST | `/employees/:id/password` | Admin | Reveal, create or regenerate an employee password |
| GET | `/approvals` | All roles | Visible account requests |
| PUT | `/approvals/:uid` | Admin, HR | `status`: `approved` or `rejected` |
| GET, PUT | `/profiles/me` | All roles | View or update own display name |
| PUT | `/profiles/me/avatar` | All roles | JPEG data URL (max 64 KB) or `null` to remove |
| GET | `/profiles/admins` | All roles | Search administrator contacts |
| GET | `/directory?search=` | All roles | Search people by name, email or employee ID |

## Business rules

- One attendance record per staff member per day (database unique constraint, returned as 409).
- A staff member cannot have overlapping leave (database exclusion constraint, returned as 409).
- Leave days are counted inclusively by calendar day and stored in a generated column.
- A leave request is decided once; the decision and `admin_remarks` are kept.
- A department with employees or HR accounts cannot be deleted.
- An employee with attendance or leave history cannot be deleted; set the status to `inactive`, which also revokes their sessions.
- Employee codes and emails are unique (email comparison is case-insensitive).

## Design decisions and known limitations

- Raw parameterized SQL with the `pg` driver is used instead of an ORM. Dynamic parts of a query, such as sort columns, come from fixed allow-lists.
- Business rules are enforced in the database (constraints) as well as in the API.
- Overlapping leave is checked against all statuses, including rejected requests.
- Generated passwords are stored encrypted (AES-256-GCM) so an admin can reveal them; login still uses the bcrypt hash.
- "Today" for attendance and the dashboard uses the `Asia/Kolkata` time zone.
- There are no automated tests yet, and login rate limiting is not implemented.