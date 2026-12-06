CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE public.leave_requests (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    uid uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
    employee_id integer NOT NULL
        REFERENCES public.employees (id) ON DELETE RESTRICT,
    leave_type text NOT NULL
        CHECK (leave_type IN ('casual', 'sick', 'earned')),
    start_date date NOT NULL,
    end_date date NOT NULL,
    leave_days integer GENERATED ALWAYS AS
        (end_date - start_date + 1) STORED,
    reason text NOT NULL,
    status text NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'approved', 'rejected')),
    admin_remarks text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT leave_dates_in_order
        CHECK (end_date >= start_date),

    CONSTRAINT leave_requests_no_overlap
        EXCLUDE USING gist (
            employee_id WITH =,
            daterange(start_date, end_date, '[]') WITH &&
        )
);

CREATE INDEX leave_requests_employee_id_idx
    ON public.leave_requests (employee_id);