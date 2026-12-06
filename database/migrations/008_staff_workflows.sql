CREATE TABLE public.account_requests (
    uid uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    requested_by integer REFERENCES public.users(id) ON DELETE SET NULL,
    target_role text NOT NULL CHECK (target_role IN ('employee', 'hr')),
    department_id integer REFERENCES public.departments(id) ON DELETE SET NULL,
    payload jsonb NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    decided_by integer REFERENCES public.users(id) ON DELETE SET NULL,
    decided_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.leave_requests
    ALTER COLUMN employee_id DROP NOT NULL,
    ADD COLUMN hr_id integer REFERENCES public.users(id) ON DELETE RESTRICT,
    ADD CONSTRAINT leave_one_staff CHECK (num_nonnulls(employee_id, hr_id) = 1),
    ADD CONSTRAINT hr_leave_no_overlap EXCLUDE USING gist (
        hr_id WITH =, daterange(start_date, end_date, '[]') WITH &&
    ) WHERE (hr_id IS NOT NULL);

ALTER TABLE public.attendance
    ALTER COLUMN employee_id DROP NOT NULL,
    ADD COLUMN hr_id integer REFERENCES public.users(id) ON DELETE RESTRICT,
    ADD CONSTRAINT attendance_one_staff CHECK (num_nonnulls(employee_id, hr_id) = 1),
    ADD CONSTRAINT attendance_hr_date_unique UNIQUE (hr_id, attendance_date);