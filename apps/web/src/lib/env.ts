export const env = {
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
  supabaseKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined,
  apiUrl: (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, ''),
};
