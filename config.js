// Paste your Supabase project's URL and "anon public" key here to turn on sync.
// Find them in Supabase: Project Settings -> API. The anon key is safe to put here:
// the database rules (supabase/schema.sql) only let each signed-in person see their own data.
// Leave them as-is to use the app in local-only mode.
window.LEVELUP_CONFIG = {
  supabaseUrl: 'https://YOUR-PROJECT.supabase.co',
  supabaseAnonKey: 'YOUR-ANON-KEY',
};
