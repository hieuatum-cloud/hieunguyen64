import type { Backend } from './net/backend';
import { LocalBackend } from './net/local';
import { SupabaseBackend } from './net/supabase';

export const BUILD_MS = 35 * 60_000;
export const PREP_MS = 5 * 60_000;
/** Đổi số này mỗi khi luật chơi thay đổi, để hai máy chạy hai phiên bản khác nhau nhận ra nhau. */
export const RULES = 1;

const env = import.meta.env as Record<string, string | undefined>;
const url = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.VITE_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const backend: Backend = url && key ? new SupabaseBackend(url, key) : new LocalBackend();
