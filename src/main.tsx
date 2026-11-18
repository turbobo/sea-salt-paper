import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applySafeAreaMode } from './ui/safe-area';
import './index.css';

// 先于首帧标记，避免刘海机型先渲染完整日志条再收起
applySafeAreaMode();
window.addEventListener('resize', () => applySafeAreaMode());
window.addEventListener('orientationchange', () => applySafeAreaMode());

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root container not found');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA：生产环境注册 service worker（离线可玩 + standalone 无浏览器手势）
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // 注册失败不影响游戏（如隐私模式）
    });
  });
}
