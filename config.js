// BookSwap configuration.
//
// Leave both values empty to run in DEMO MODE: everything is stored in this
// browser's localStorage (no shared data, no real accounts).
//
// To use a real backend, create a Supabase project, run supabase/schema.sql in
// its SQL editor, then paste the values from Project Settings → API below.
// The anon key is designed to be public; access is enforced by Row Level
// Security policies in the database.
window.BOOKSWAP_CONFIG = {
    SUPABASE_URL: '',
    SUPABASE_ANON_KEY: ''
};
