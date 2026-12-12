/**
 * 在线联机诊断日志：始终写入内存环形缓冲，控制台输出可通过
 * `?netlog=1`、localStorage 或 window.ssapNetLog.setConsole(true) 打开。
 * 日志只记录消息类型、数量、版本号等元数据，不记录手牌与账号凭证。
 */

export type NetLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface NetLogEntry {
  seq: number;
  at: number;
  level: NetLogLevel;
  scope: string;
  event: string;
  detail?: unknown;
}

const MAX_ENTRIES = 800;
const CONSOLE_FLAG_KEY = 'ssap.netlog.console';
const SESSION_START = Date.now();

const entries: NetLogEntry[] = [];
let nextSeq = 1;
let consoleEnabled = readConsoleFlag();

function readConsoleFlag(): boolean {
  try {
    if (typeof window !== 'undefined') {
      const flag = new URLSearchParams(window.location.search).get('netlog');
      if (flag === '1') {
        return true;
      }
      if (flag === '0') {
        return false;
      }
      const stored = window.localStorage.getItem(CONSOLE_FLAG_KEY);
      if (stored === '1') {
        return true;
      }
      if (stored === '0') {
        return false;
      }
    }
  } catch (error) {
    // 隐私模式下 localStorage 可能不可用
  }
  return typeof window !== 'undefined' && Boolean(import.meta.env.DEV);
}

function two(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

function clockOf(timestamp: number): string {
  const date = new Date(timestamp);
  return `${two(date.getHours())}:${two(date.getMinutes())}:${two(
    date.getSeconds(),
  )}.${String(date.getMilliseconds()).padStart(3, '0')}`;
}

function truncate(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function formatDetail(detail: unknown): string {
  if (detail === undefined || detail === null) {
    return '';
  }
  if (typeof detail === 'string') {
    return truncate(detail, 400);
  }
  if (typeof detail !== 'object') {
    return String(detail);
  }
  try {
    const text = JSON.stringify(detail, (_key, value: unknown) => {
      if (value instanceof Error) {
        return { name: value.name, message: value.message };
      }
      if (typeof value === 'string') {
        return truncate(value, 300);
      }
      if (typeof value === 'bigint') {
        return value.toString();
      }
      return value;
    });
    return truncate(text ?? '', 600);
  } catch (error) {
    return '[无法序列化的日志详情]';
  }
}

function emitToConsole(entry: NetLogEntry): void {
  if (!consoleEnabled) {
    return;
  }
  const elapsed = entry.at - SESSION_START;
  const detail = formatDetail(entry.detail);
  const line = `[ssap-net] ${clockOf(entry.at)} (+${elapsed}ms) ${entry.level.toUpperCase()} ${entry.scope} · ${entry.event}${detail ? ` ${detail}` : ''}`;
  if (entry.level === 'error') {
    console.error(line);
  } else if (entry.level === 'warn') {
    console.warn(line);
  } else if (entry.level === 'debug') {
    console.debug(line);
  } else {
    console.info(line);
  }
}

export function netLog(
  scope: string,
  event: string,
  detail?: unknown,
  level: NetLogLevel = 'info',
): void {
  const entry: NetLogEntry = {
    seq: nextSeq,
    at: Date.now(),
    level,
    scope,
    event,
    detail,
  };
  nextSeq += 1;
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) {
    entries.splice(0, entries.length - MAX_ENTRIES);
  }
  emitToConsole(entry);
}

export function getNetLogEntries(): NetLogEntry[] {
  return entries.slice();
}

export function clearNetLog(): void {
  entries.length = 0;
}

export function setNetLogConsoleEnabled(enabled: boolean): void {
  consoleEnabled = enabled;
  try {
    window.localStorage?.setItem(CONSOLE_FLAG_KEY, enabled ? '1' : '0');
  } catch (error) {
    // 存储不可用时仅影响下次启动的默认值
  }
}

function pageInfo(): string[] {
  if (typeof window === 'undefined') {
    return ['页面: 非浏览器环境'];
  }
  const lines = [`页面: ${window.location.href}`];
  if (typeof navigator !== 'undefined') {
    lines.push(`UA: ${navigator.userAgent}`);
  }
  try {
    lines.push(`可见性: ${document.visibilityState}`);
  } catch (error) {
    // 忽略
  }
  return lines;
}

/** 生成可直接粘贴给开发者排查的纯文本日志。 */
export function formatNetLog(): string {
  const list = entries;
  const header = [
    '海盐折纸 · 网络诊断日志',
    `生成时间: ${new Date().toLocaleString()}`,
    `会话起点: ${new Date(SESSION_START).toLocaleString()}`,
    ...pageInfo(),
    `日志条数: ${list.length}（最多保留 ${MAX_ENTRIES} 条）`,
    '----------------------------------------',
  ];
  const lines = list.map((entry) => {
    const elapsed = entry.at - SESSION_START;
    const detail = formatDetail(entry.detail);
    return `${clockOf(entry.at)} (+${elapsed}ms) ${entry.level
      .toUpperCase()
      .padEnd(5)} ${entry.scope} · ${entry.event}${detail ? ` ${detail}` : ''}`;
  });
  return [...header, ...lines].join('\n');
}

interface NetLogConsoleApi {
  entries: () => NetLogEntry[];
  dump: () => string;
  clear: () => void;
  setConsole: (enabled: boolean) => void;
}

declare global {
  interface Window {
    ssapNetLog?: NetLogConsoleApi;
  }
}

if (typeof window !== 'undefined') {
  window.ssapNetLog = {
    entries: getNetLogEntries,
    dump: formatNetLog,
    clear: clearNetLog,
    setConsole: setNetLogConsoleEnabled,
  };
  window.addEventListener('error', (event) => {
    netLog(
      'window',
      'error',
      {
        message: event.message,
        source: event.filename,
        line: event.lineno,
        column: event.colno,
        stack:
          event.error instanceof Error ? event.error.stack : undefined,
      },
      'error',
    );
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason: unknown = event.reason;
    netLog(
      'window',
      'unhandled-rejection',
      reason instanceof Error
        ? { message: reason.message, stack: reason.stack }
        : { reason: String(reason) },
      'error',
    );
  });
}
