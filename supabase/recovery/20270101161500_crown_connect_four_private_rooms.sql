-- Isolated proposal. Requires owner approval before application.
BEGIN;
CREATE TABLE IF NOT EXISTS public.crown_connect_four_rooms (
 code text PRIMARY KEY CHECK (code ~ '^[A-F0-9]{12}$'),
 owner_id uuid NOT NULL,
 arena text NOT NULL DEFAULT 'classic' CHECK (arena IN ('classic','extreme')),
 UNIQUE (owner_id, arena),
 state jsonb NOT NULL CHECK (jsonb_typeof(state)='object'),
 version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
 expires_at timestamptz NOT NULL
);
ALTER TABLE public.crown_connect_four_rooms ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.crown_connect_four_rooms FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON public.crown_connect_four_rooms TO service_role;
COMMIT;
