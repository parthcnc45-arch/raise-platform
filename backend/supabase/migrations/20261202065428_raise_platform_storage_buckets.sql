-- Bucket configuration only. Supabase provisions the storage schema.
INSERT INTO storage.buckets (id, name, public) VALUES
  ('gp-application-decks', 'gp-application-decks', false),
  ('gp-application-profile-images', 'gp-application-profile-images', false)
ON CONFLICT (id) DO NOTHING;
