/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOEASY_APPKEY?: string;
  readonly VITE_GOEASY_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}