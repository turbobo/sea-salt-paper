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
const INCIDENT_KEY = 'ssap.netlog.incident.v1';
const INCIDENT_MAX_ENTRIES = 160;
const INCIDENT_MAX_PER_SESSION = 12;
const INCIDENT_DEDUPE_MS = 6_000;
const SESSION_START = Date.now();

const entries: NetLogEntry[] = [];
let nextSeq = 1;
let consoleEnabled = readConsoleFlag();
let logContext: Record<string, unknown> = {};
let lastIncident: StoredIncident | null = readStoredIncident();
let lastIncidentKind = '';
let lastIncidentAt = 0;
let incidentCount = 0;

interface StoredIncident {
  at: number;
  kind: string;
  report: string;
}

function readStoredIncident(): StoredIncident | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    const raw = window.localStorage.getItem(INCIDENT_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as StoredIncident;
    if (
      typeof parsed?.at !== 'number' ||
      typeof parsed.report !== 'string'
    ) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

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
  const line = `[ssap-net] ${formatEntryLine(entry)}`;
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

function formatEntryLine(entry: NetLogEntry): string {
  const elapsed = entry.at - SESSION_START;
  const detail = formatDetail(entry.detail);
  return `${clockOf(entry.at)} (+${elapsed}ms) ${entry.level
    .toUpperCase()
    .padEnd(5)} ${entry.scope} · ${entry.event}${detail ? ` ${detail}` : ''}`;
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

/** 补充房间、角色、客户端等上下文，异常快照会自动带上。 */
export function setNetLogContext(next: Record<string, unknown>): void {
  logContext = { ...logContext, ...next };
}

function buildIncidentReport(
  kind: string,
  at: number,
  detail: unknown,
  context: Record<string, unknown>,
  list: NetLogEntry[],
): string {
  const header = [
    '海盐折纸 · 联机异常自动快照',
    `异常类型: ${kind}`,
    `发生时间: ${new Date(at).toLocaleString()}`,
    `会话起点: ${new Date(SESSION_START).toLocaleString()}`,
    ...pageInfo(),
    `上下文: ${formatDetail(context) || '(空)'}`,
    `异常详情: ${formatDetail(detail) || '(无)'}`,
    `快照日志: ${list.length} 条`,
    '----------------------------------------',
  ];
  return [...header, ...list.map(formatEntryLine)].join('\n');
}

/**
 * 记录一次联机异常：自动打印到控制台，并持久化最近一次快照。
 * 刷新页面后仍可通过“复制诊断日志”导出上一次异常。
 */
export function markNetLogIncident(
  kind: string,
  detail?: unknown,
): boolean {
  const now = Date.now();
  if (kind === lastIncidentKind && now - lastIncidentAt < INCIDENT_DEDUPE_MS) {
    return false;
  }
  if (incidentCount >= INCIDENT_MAX_PER_SESSION) {
    return false;
  }
  lastIncidentKind = kind;
  lastIncidentAt = now;
  incidentCount += 1;
  // 先写入标记，确保手动导出的日志里也能看到异常点。
  netLog('incident', kind, detail, 'error');
  const snapshot = entries.slice(-INCIDENT_MAX_ENTRIES);
  const report = buildIncidentReport(kind, now, detail, logContext, snapshot);
  lastIncident = { at: now, kind, report };
  try {
    window.localStorage?.setItem(INCIDENT_KEY, JSON.stringify(lastIncident));
  } catch (error) {
    // 隐私模式或存储已满时忽略，控制台输出仍然保留
  }
  try {
    if (typeof window !== 'undefined') {
      // 异常日志不受 ?netlog 开关影响，确保用户反馈时一定能拿到。
      console.error(`[ssap-net][INCIDENT] ${kind}\n${report}`);
      window.dispatchEvent(
        new CustomEvent('ssap:incident', { detail: { kind, at: now } }),
      );
    }
  } catch (error) {
    // 控制台或事件不可用时忽略
  }
  return true;
}

export function getLastIncidentReport(): string {
  return lastIncident?.report ?? '(无异常快照)';
}

export function clearNetLogIncident(): void {
  lastIncident = null;
  lastIncidentKind = '';
  lastIncidentAt = 0;
  try {
    window.localStorage?.removeItem(INCIDENT_KEY);
  } catch (error) {
    // 忽略
  }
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
  const lines = list.map(formatEntryLine);
  const incident = lastIncident
    ? [
        '',
        '========================================',
        '上次异常自动快照（刷新后仍保留）',
        '========================================',
        lastIncident.report,
      ]
    : [];
  return [...header, ...lines, ...incident].join('\n');
}

interface NetLogConsoleApi {
  entries: () => NetLogEntry[];
  dump: () => string;
  clear: () => void;
  setConsole: (enabled: boolean) => void;
  incident: (kind: string, detail?: unknown) => boolean;
  lastIncident: () => string;
  clearIncident: () => void;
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
    incident: markNetLogIncident,
    lastIncident: getLastIncidentReport,
    clearIncident: clearNetLogIncident,
  };
  window.addEventListener('error', (event) => {
    const detail = {
      message: event.message,
      source: event.filename,
      line: event.lineno,
      column: event.colno,
      stack: event.error instanceof Error ? event.error.stack : undefined,
    };
    netLog('window', 'error', detail, 'error');
    markNetLogIncident('runtime-error', detail);
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason: unknown = event.reason;
    const detail =
      reason instanceof Error
        ? { message: reason.message, stack: reason.stack }
        : { reason: String(reason) };
    netLog('window', 'unhandled-rejection', detail, 'error');
    markNetLogIncident('unhandled-rejection', detail);
  });
}
