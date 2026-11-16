import type { ClientMessage, ServerMessage } from './lan-protocol';

export interface LanClient {
  send(message: ClientMessage): void;
  close(): void;
}

export function lanWsUrl(): string {
  try {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname;
    const port = window.location.port === '8787' ? window.location.port : '8787';
    return `${protocol}//${host}:${port}/ws`;
  } catch (error) {
    return 'ws://localhost:8787/ws';
  }
}

export function createLanClient(handlers: {
  onOpen: () => void;
  onClose: () => void;
  onMessage: (message: ServerMessage) => void;
}): LanClient {
  let closed = false;
  let notifiedClose = false;
  let socket: WebSocket;

  const notifyClose = () => {
    if (!closed && !notifiedClose) {
      notifiedClose = true;
      handlers.onClose();
    }
  };

  try {
    socket = new WebSocket(lanWsUrl());
  } catch (error) {
    notifyClose();
    return { send: () => undefined, close: () => undefined };
  }

  socket.onopen = () => {
    handlers.onOpen();
  };
  socket.onclose = notifyClose;
  socket.onerror = notifyClose;
  socket.onmessage = (event) => {
    try {
      handlers.onMessage(JSON.parse(String(event.data)) as ServerMessage);
    } catch (error) {
      // 忽略非法消息
    }
  };

  return {
    send(message: ClientMessage) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      }
    },
    close() {
      closed = true;
      socket.close();
    },
  };
}