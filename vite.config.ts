import { defineConfig } from 'vitest/config';

export default defineConfig({
  // NEXT_PUBLIC_SUPABASE_ là tên biến mà Vercel tự tạo khi nối Supabase từ Marketplace.
  envPrefix: ['VITE_', 'NEXT_PUBLIC_SUPABASE_'],
  test: { testTimeout: 40_000 },
  build: { target: 'es2022', sourcemap: false },
});
