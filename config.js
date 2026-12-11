// Supabase URL and publishable key are public browser settings. Never add a
// Supabase secret/service-role key here.
export const config = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL || "",
  supabasePublishableKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
};
