-- Isolated proposal. Requires owner approval before application.
BEGIN;
CREATE TABLE IF NOT EXISTS public.color_memory_rooms (
 code text PRIMARY KEY CHECK (code ~ '^[A-F0-9]{12}$'),
 owner_id uuid UNIQUE NOT NULL,
 state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
 version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
 expires_at timestamptz NOT NULL
);
ALTER TABLE public.color_memory_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.color_memory_rooms FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.color_memory_rooms TO service_role;
COMMIT;
