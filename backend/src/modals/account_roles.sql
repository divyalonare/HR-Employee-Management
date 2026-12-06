ALTER TABLE public.users
    ADD COLUMN role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'hr', 'employee')),
    ADD COLUMN employee_id integer UNIQUE REFERENCES public.employees(id) ON DELETE CASCADE,
    ADD COLUMN department_id integer REFERENCES public.departments(id) ON DELETE RESTRICT,
    ADD COLUMN full_name text,
    ADD COLUMN credential_version integer NOT NULL DEFAULT 0,
    ADD CONSTRAINT users_role_profile_check CHECK (
        (role = 'admin' AND employee_id IS NULL AND department_id IS NULL)
        OR (role = 'hr' AND employee_id IS NULL AND department_id IS NOT NULL AND full_name IS NOT NULL)
        OR (role = 'employee' AND employee_id IS NOT NULL AND department_id IS NULL)
    );
