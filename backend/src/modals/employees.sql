CREATE TABLE public.employees (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uid uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    employee_code text NOT NULL UNIQUE,
    full_name text NOT NULL,
    email text NOT NULL,
    phone text,
    gender text,
    date_of_birth date,
    date_of_joining date NOT NULL,
    department_id integer NOT NULL
        REFERENCES public.departments (id) ON DELETE RESTRICT,
    designation text NOT NULL,
    salary numeric(12, 2) NOT NULL CHECK (salary >= 0),
    status text NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    address text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (date_of_birth IS NULL OR date_of_birth <= date_of_joining)
);

CREATE UNIQUE INDEX employees_email_unique
    ON public.employees (lower(email));

CREATE INDEX employees_department_id_idx
    ON public.employees (department_id);