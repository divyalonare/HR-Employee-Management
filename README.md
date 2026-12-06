# HR Employee Management

## Run locally

Use Node.js 24 and PostgreSQL. Run the commands from the repository root.

1. Run `npm --prefix backend ci` and `npm --prefix frontend ci`.
2. Copy `backend/.env.example` to `backend/.env`. Set `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` for your database. Generate a JWT secret with `node -p "require('node:crypto').randomBytes(32).toString('hex')"` and set `JWT_SECRET` locally.
3. For a fresh database, open a shell in `backend/` and run `node --env-file=.env src/modals/initialize.js` with a PostgreSQL role allowed to install `btree_gist`. The schema source lives in `backend/src/modals/`. The SQL under `database/migrations/` documents the pgAdmin changes. For an existing database, apply pending migrations in number order. Migration `007_add_account_roles.sql` preserves existing admin sign-ins. Migration `008_staff_workflows.sql` adds approval requests and HR attendance and leave records.
4. In `backend/`, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your shell. Run `node --env-file=.env src/create-admin.js` once, then clear those shell variables. The seed script requires at least 12 characters and at most 72 UTF-8 bytes for the password.
5. From the repository root, start `npm --prefix backend run dev` and `npm --prefix frontend run dev` in separate terminals. Open `http://127.0.0.1:5173` and sign in with the seeded admin.

Vite forwards `/api` to `http://127.0.0.1:3000` by default. If you change the API port, set `HR_API_TARGET` in the frontend shell before starting Vite. Run `npm --prefix frontend run build` for the production bundle and `npm --prefix frontend run preview` to preview it locally with the API running.

## Assignment walkthrough

| Module | Verify in the app |
| --- | --- |
| Authentication and dashboard | Open a protected page while signed out, sign in, check all four totals and recently added employees, then sign out. |
| Departments | Add, search, edit, and delete a department. Assign an employee and confirm the employee count and deletion conflict. |
| Employees | Create and update a profile, search by name, email, and employee ID, filter by department and designation, sort, and paginate. Confirm deletion of an employee with an empty history. |
| Attendance | Mark attendance, open the record, search and filter by date or employee, and check the summary. Repeat the entry to confirm the duplicate rule. |
| Leave | Submit a request, confirm overlap handling, approve or reject pending requests, and filter by employee, status, and date. |
| Reports | Review department distribution, active/inactive totals, daily attendance, employee attendance history, leave totals, and joining records. Change the date filters and download the employee CSV. |

The frontend is a React application with protected routes, reusable forms, confirmation dialogs, status feedback, charts, and responsive navigation. The app supports admin, HR, and employee accounts. See the access matrix below.

## Account access

| Role | Permissions |
| --- | --- |
| Admin | All management features, including creating, editing, deleting, and generating passwords for HR and employee accounts. |
| HR | View and edit employee records, manage attendance, and decide employee leave within the assigned department. Clock in and out for themselves, submit personal leave, and request HR accounts. View the active HR directory across departments. |
| Employee | Browse employee records, request new employee accounts, edit their own profile, submit and view their own leave, and clock in or out for themselves. |

Creating an HR or employee account generates a password. Admins can reopen it using the Password column. Admins can generate a replacement, which invalidates existing sessions, or use the same action to enable sign-in for employee records created before accounts were introduced. The admin can update an employee’s sign-in email by editing their email; an HR edit changes only the employee’s contact email.

| Method and path | Account action |
| --- | --- |
| GET /api/hr | Directory for admins and HR |
| POST /api/hr | Admin creates an HR account with `full_name`, `email`, `department_id`, and optional `is_active` |
| PUT /api/hr/:uid | Admin updates an HR account using the same fields |
| DELETE /api/hr/:uid | Admin deletes an HR account |
| GET /api/hr/:uid/password | Admin reveals a saved HR password |
| GET /api/employees/:id/password | Admin reveals a saved employee password |
| POST /api/hr/:uid/password | Admin generates a replacement HR password |
| POST /api/employees/:id/password | Admin enables sign-in or generates a replacement employee password |

Passwords are returned as `generated_password` on creation, reset, and admin-only reveal. Ordinary record reads omit passwords. Set `PASSWORD_VAULT_KEY` in `backend/.env` to a separate 32-byte hex key. Keep the same key across restarts. Migration `010_generated_password_vault.sql` adds encrypted storage. Older passwords require a reset before they can be revealed. Employee self-service requests to `/api/leaves` are always scoped to the signed-in employee, regardless of any employee ID in the request.

Employee account requests are reviewed by an admin or the HR assigned to the requested department. HR account requests require an admin decision. Only approval creates the account and issues the generated password. Sign-in verifies the password hash. The app also stores an encrypted copy of generated passwords for admin reveal. The dashboard's theme switch remembers the browser preference. The staff activity chart uses recorded attendance for worked days and approved calendar days for leave, within the selected dates.

| Method and path | Workflow |
| --- | --- |
| GET /api/approvals | List visible account requests |
| PUT /api/approvals/:uid | Approve or reject a pending request |
| GET /api/profiles/me | View the signed-in account |
| PUT /api/profiles/me | Update your display name |
| GET /api/profiles/admins | Search administrator contacts with `search` |
| PUT /api/attendance/:id | Update attendance for a visible staff member |
| PUT /api/leaves/:id | Edit an accessible pending leave request |
| GET /api/departments?catalog=true | List department names and IDs for account forms |

For attendance and leave, `hr_id` accepts an HR UID in place of `employee_id`. HR may omit both fields to submit their own leave. Admin or same-department HR can decide employee leave. Only admins can decide HR leave.

The top-bar people search finds employees, HR, and administrators by name, email, or employee ID, subject to department permissions. The account menu opens **My profile**, where users can upload, change, or remove their photo. Migration `009_profile_avatars.sql` adds photo storage for existing databases.

| Method and path | Directory and photo action |
| --- | --- |
| GET /api/directory?search= | Search accessible staff records by name, email, or employee ID |
| GET /api/directory/:role/:uid | Read an accessible staff contact card |
| PUT /api/profiles/me/avatar | Save a bounded JPEG data URL as `avatar_data`, or send `null` to remove it |

## API

Send JSON request bodies. Records have a PostgreSQL-generated UUID in `uid`. Routes accept UUIDs or existing numeric IDs in resource paths and in `department_id` and `employee_id` request fields and filters. Login returns a one-hour token. Include `Authorization: Bearer <token>` on management requests. For logout, the client clears its token.

| Method and path | Request details |
| --- | --- |
| POST /api/auth/login | `email`, `password` |
| GET /api/dashboard | Totals, present today in IST, pending leave, and recent employees |
| GET /api/departments | Optional `search` |
| POST /api/departments | `name`, optional `description`, optional `status` |
| PUT /api/departments/:id | `name`, `status`, optional `description` |
| DELETE /api/departments/:id | Returns 409 when employees are assigned |
| GET /api/employees | `search`, `department_id`, `designation`, `status`, `page`, `limit`, `sort`, `order` |
| POST /api/employees | Employee fields below |
| GET /api/employees/:id | Employee profile |
| PUT /api/employees/:id | Full employee payload |
| DELETE /api/employees/:id | Returns 409 when attendance or leave history exists |
| GET /api/attendance/me | HR and employee accounts read their own attendance for today in IST |
| POST /api/attendance/me | HR and employee accounts send `action` as `clock_in` or `clock_out` for themselves |
| POST /api/attendance | `employee_id`, `attendance_date`, `status`, optional `check_in_time`, `check_out_time`, `remarks` |
| GET /api/attendance | `date`, `from`, `to`, `employee_id`, `search`. Use `employee_id` for attendance history. |
| GET /api/attendance/:id | Attendance record by ID |
| POST /api/leaves | `employee_id`, `leave_type`, `start_date`, `end_date`, `reason` |
| GET /api/leaves | `employee_id`, `status`, `from`, `to` |
| PUT /api/leaves/:id/status | `status` of `approved` or `rejected`, optional `admin_remarks` |
| GET /api/reports/summary | Optional `from` and `to` for attendance, leave, and joining records |
| GET /api/reports/employees.csv | Optional `from` and `to` for joining dates |

Employee writes require `employee_code`, `full_name`, `email`, `date_of_joining`, `department_id`, `designation`, and `salary`. Optional fields include `phone`, `gender`, `date_of_birth`, `address`, and `status` (defaults to `active`). Employee listing defaults to page 1, 20 results, sorted by `full_name` ascending. Sort fields are `id`, `employee_code`, `full_name`, `email`, `designation`, `date_of_joining`, `created_at`, and `salary`.

Use `YYYY-MM-DD` for dates. Attendance statuses are `present`, `absent`, `half_day`, and `leave`. Leave types are `casual`, `sick`, and `earned`. Leave requests start as pending, count inclusive calendar days, and can be decided once. The overlap constraint covers all statuses.
