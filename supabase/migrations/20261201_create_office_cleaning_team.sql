
-- PURESPACE - Office Cleaning Team
-- Independent table for Office Cleaning staff.
-- This table does not modify Airbnb cleaners or existing client records.

CREATE TABLE IF NOT EXISTS public.office_cleaning_team (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,

    position TEXT NOT NULL DEFAULT 'Cleaner',
    hire_date DATE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT office_cleaning_team_name_not_empty
        CHECK (LENGTH(TRIM(full_name)) > 0),

    CONSTRAINT office_cleaning_team_position_not_empty
        CHECK (LENGTH(TRIM(position)) > 0)
);

-- Prevent duplicate email addresses, ignoring uppercase/lowercase
-- and surrounding spaces. Multiple staff members may have no email.
CREATE UNIQUE INDEX IF NOT EXISTS
    office_cleaning_team_email_unique
ON public.office_cleaning_team (LOWER(TRIM(email)))
WHERE email IS NOT NULL AND TRIM(email) <> '';

-- Useful indexes for searching and filtering staff.
CREATE INDEX IF NOT EXISTS
    office_cleaning_team_active_idx
ON public.office_cleaning_team (is_active);

CREATE INDEX IF NOT EXISTS
    office_cleaning_team_name_idx
ON public.office_cleaning_team (full_name);

-- Enable Row Level Security.
-- Management API routes will access this table using the server-side
-- Supabase admin client after verifying the Office Cleaning admin session.
ALTER TABLE public.office_cleaning_team
ENABLE ROW LEVEL SECURITY;
