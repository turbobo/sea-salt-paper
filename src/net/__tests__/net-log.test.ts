import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearNetLog,
  formatNetLog,
  getNetLogEntries,
  netLog,
} from '../net-log';

describe('net-log', () => {
  beforeEach(() => {
    clearNetLog();
  });

  it('记录作用域、事件与结构化详情', () => {
    netLog('room', 'connect:start', { roomId: '123456', host: true });
    const entries = getNetLogEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      scope: 'room',
      event: 'connect:start',
      level: 'info',
    });
    const text = formatNetLog();
    expect(text).toContain('网络诊断日志');
    expect(text).toContain('connect:start');
    expect(text).toContain('123456');
  });

  it('超过上限时丢弃最早条目', () => {
    for (let index = 0; index < 850; index += 1) {
      netLog('room', `event-${index}`);
    }
    const entries = getNetLogEntries();
    expect(entries).toHaveLength(800);
    expect(entries[0]?.event).toBe('event-50');
    expect(entries[entries.length - 1]?.event).toBe('event-849');
  });

  it('格式化 Error 详情时不丢失错误信息', () => {
    netLog('tencent', 'login:fail', new Error('连接超时'), 'error');
    const text = formatNetLog();
    expect(text).toContain('login:fail');
    expect(text).toContain('连接超时');
  });
});
