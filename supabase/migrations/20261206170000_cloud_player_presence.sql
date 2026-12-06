-- Real-time cloud player online presence per shard & map for /api/servers and Admin Dashboard
CREATE TABLE IF NOT EXISTS public.player_online_presence (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL DEFAULT '',
  server_id TEXT NOT NULL,
  map_id TEXT NOT NULL DEFAULT 'town',
  coop_room_code TEXT,
  lease_id TEXT NOT NULL DEFAULT '',
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_online_presence_last_seen
  ON public.player_online_presence (last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_player_online_presence_server_seen
  ON public.player_online_presence (server_id, last_seen_at DESC);

ALTER TABLE public.player_online_presence ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.player_online_presence FROM public, anon, authenticated;
GRANT ALL ON TABLE public.player_online_presence TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'player_online_presence'
      AND policyname = 'Service role full access player_online_presence'
  ) THEN
    CREATE POLICY "Service role full access player_online_presence"
      ON public.player_online_presence
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END
$$;
