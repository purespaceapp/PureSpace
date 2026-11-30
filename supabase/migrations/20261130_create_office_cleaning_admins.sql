
-- PURESPACE - Office Cleaning Management
-- Independent administrator accounts

CREATE TABLE IF NOT EXISTS public.office_cleaning_admins (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,

    role TEXT NOT NULL DEFAULT 'admin'
        CHECK (role IN ('admin', 'manager')),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate email addresses, ignoring case and surrounding spaces.
CREATE UNIQUE INDEX IF NOT EXISTS office_cleaning_admins_email_unique
ON public.office_cleaning_admins (LOWER(TRIM(email)));

-- Enable Row Level Security.
-- Access will be handled through secure server-side authentication.
ALTER TABLE public.office_cleaning_admins ENABLE ROW LEVEL SECURITY;
