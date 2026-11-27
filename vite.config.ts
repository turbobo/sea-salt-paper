import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // 包内 jsnext:main 指向未编译的 src，Vite 会解析失败；固定使用浏览器 UMD 构建。
      'leancloud-realtime': 'leancloud-realtime/dist/realtime.browser.js',
    },
  },
  build: {
    target: 'es2020',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
