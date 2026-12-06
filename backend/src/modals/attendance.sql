CREATE TABLE public.attendance (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uid uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    employee_id integer NOT NULL
        REFERENCES public.employees (id) ON DELETE RESTRICT,
    attendance_date date NOT NULL,
    check_in_time time,
    check_out_time time,
    status text NOT NULL
        CHECK (status IN ('present', 'absent', 'half_day', 'leave')),
    remarks text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT attendance_employee_date_unique
        UNIQUE (employee_id, attendance_date)
);

CREATE INDEX attendance_date_idx
    ON public.attendance (attendance_date);