// Browser-safe Supabase configuration.
// The project URL and publishable key are designed for frontend use.
// NEVER put a service_role or secret key in this file or in GitHub.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

export const SUPABASE_URL = "https://noquepvdolemrdwznexs.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_2Vr9hhxEDI_k0w0wBGbhRg_5FIwSGfg";

export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
  SUPABASE_PUBLISHABLE_KEY.length > 20 &&
  !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_SUPABASE_PUBLISHABLE_KEY");

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
  : null;
