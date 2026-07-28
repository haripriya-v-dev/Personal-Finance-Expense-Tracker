import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables immediately
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;

// Fallback error check if variables are missing
if (!supabaseUrl || !supabaseKey) {
  console.error("❌ ERROR: Missing SUPABASE_URL or SUPABASE_KEY in .env file!");
}

export const supabase = createClient(supabaseUrl, supabaseKey);