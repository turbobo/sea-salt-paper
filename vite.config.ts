import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const CLOUDBASE_ORIGIN =
  'https://civil-marlin-d7g8u8phifbf7e367-1308816350.ap-shanghai.app.tcloudbase.com';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2020',
  },
  server: {
    // 与 EdgeOne 边缘函数代理保持一致：前端只请求同源 /tencent-usersig，
    // 由服务端转发到 CloudBase，避免浏览器跨域。
    proxy: {
      '/tencent-usersig': {
        target: CLOUDBASE_ORIGIN,
        changeOrigin: true,
        secure: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
