import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import qrcode from 'qrcode-terminal';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.LAN_PORT || 8787);
const dist = path.join(__dirname, '..', 'dist');

const app = express();
app.use(express.static(dist));
app.get('*', (req, res) => {
  res.sendFile(path.join(dist, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

let nextClientId = 1;
const rooms = new Map();
const HOST_GRACE_MS = 90_000;

function send(ws, message) {
  if (ws && ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function playersPayload(room) {
  return Array.from(room.clients.values()).map((client) => ({
    clientId: client.id,
    name: client.name,
    seat: client.seat ?? null,
    connected: client.connected !== false,
  }));
}

function roomSummaries() {
  return [...rooms.values()]
    .filter((room) => room.hostConnected !== false)
    .map((room) => {
      const host = room.clients.get(room.hostId);
      const players = room.clients.size;
      return {
        roomId: room.code,
        hostName: host?.name ?? '房主',
        players,
        capacity: 4,
        started: room.started,
        joinable: !room.started && players < 4,
        access: 'public',
        updatedAt: room.updatedAt,
      };
    })
    .sort((left, right) => right.updatedAt - left.updatedAt);
}

function broadcast(room, message, exceptId) {
  for (const client of room.clients.values()) {
    if (client.id !== exceptId && client.connected !== false) {
      send(client.ws, message);
    }
  }
}

function newCode() {
  let code = '';
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
  } while (rooms.has(code));
  return code;
}

function sanitizeName(value) {
  const name = String(value ?? '').trim().slice(0, 12);
  return name || '玩家';
}

function findRoom(client) {
  if (!client.roomCode) {
    return null;
  }
  return rooms.get(client.roomCode) ?? null;
}

function closeRoom(room) {
  if (room.hostGraceTimer) {
    clearTimeout(room.hostGraceTimer);
    room.hostGraceTimer = null;
  }
  broadcast(room, { type: 'host-left' });
  for (const member of room.clients.values()) {
    member.roomCode = null;
  }
  rooms.delete(room.code);
  console.log(`[room ${room.code}] closed`);
}

function removeClient(client, options = {}) {
  const room = findRoom(client);
  if (!room) {
    return;
  }
  const isHost = room.hostId === client.id;
  if (isHost) {
    if (options.hostLeave) {
      closeRoom(room);
      return;
    }
    if (!client.connected && !client.ws) {
      return;
    }
    client.connected = false;
    client.ws = null;
    room.hostConnected = false;
    room.updatedAt = Date.now();
    broadcast(room, {
      type: 'host-status',
      connected: false,
      hostId: room.hostId,
      players: playersPayload(room),
    });
    if (room.hostGraceTimer) {
      clearTimeout(room.hostGraceTimer);
    }
    room.hostGraceTimer = setTimeout(() => {
      if (!room.hostConnected) {
        closeRoom(room);
      }
    }, HOST_GRACE_MS);
    console.log(`[room ${room.code}] host disconnected, waiting ${HOST_GRACE_MS / 1000}s`);
    return;
  }

  if (!room.started) {
    room.clients.delete(client.id);
    room.updatedAt = Date.now();
    client.roomCode = null;
    broadcast(room, {
      type: 'room-info',
      players: playersPayload(room),
      started: false,
    });
    console.log(`[room ${room.code}] ${client.name} left`);
    return;
  }

  if (!client.connected && !client.ws) {
    return;
  }
  client.connected = false;
  client.ws = null;
  broadcast(room, {
    type: 'room-info',
    players: playersPayload(room),
    started: true,
  });
  console.log(`[room ${room.code}] ${client.name} disconnected`);
}

wss.on('connection', (ws) => {
  const client = {
    id: `c${nextClientId++}`,
    name: '',
    ws,
    connected: true,
    roomCode: null,
    seat: null,
    resumeToken: null,
  };

  // 连接即广播局域网可访问地址（物理网卡），房主电脑以 localhost 打开时用于提示访客
  send(ws, { type: 'lan-info', urls: lanUrls() });

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch (error) {
      return;
    }

    if (message.type === 'list-rooms') {
      send(ws, { type: 'room-list', rooms: roomSummaries() });
      return;
    }

    if (message.type === 'create') {
      const room = {
        code: newCode(),
        hostId: client.id,
        hostToken: randomUUID(),
        hostConnected: true,
        hostGraceTimer: null,
        started: false,
        clients: new Map(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      client.name = sanitizeName(message.name);
      room.clients.set(client.id, client);
      client.roomCode = room.code;
      rooms.set(room.code, room);
      send(ws, {
        type: 'created',
        code: room.code,
        clientId: client.id,
        token: room.hostToken,
        name: client.name,
      });
      broadcast(room, {
        type: 'room-info',
        players: playersPayload(room),
        started: false,
      });
      console.log(`[room ${room.code}] created by ${client.name}`);
      return;
    }

    if (message.type === 'join') {
      const room = rooms.get(String(message.code ?? ''));
      if (!room) {
        send(ws, { type: 'error', message: '房间不存在' });
        return;
      }
      if (room.started) {
        send(ws, { type: 'error', message: '房间已开局' });
        return;
      }
      if (room.clients.size >= 4) {
        send(ws, { type: 'error', message: '房间已满' });
        return;
      }
      client.name = sanitizeName(message.name);
      client.connected = true;
      client.resumeToken = randomUUID();
      room.clients.set(client.id, client);
      client.roomCode = room.code;
      room.updatedAt = Date.now();
      send(ws, {
        type: 'joined',
        code: room.code,
        clientId: client.id,
        hostId: room.hostId,
        token: client.resumeToken,
        players: playersPayload(room),
      });
      broadcast(room, {
        type: 'room-info',
        players: playersPayload(room),
        started: false,
      });
      console.log(`[room ${room.code}] ${client.name} joined`);
      return;
    }

    if (message.type === 'resume-host') {
      const room = rooms.get(String(message.code ?? ''));
      if (!room || room.hostToken !== String(message.token ?? '')) {
        send(ws, { type: 'error', message: '无法恢复房间，房主凭证已失效' });
        return;
      }
      const previousHost = room.clients.get(room.hostId);
      if (previousHost && previousHost.id !== client.id) {
        room.clients.delete(previousHost.id);
        previousHost.roomCode = null;
        if (previousHost.ws) {
          previousHost.connected = false;
          try {
            previousHost.ws.close();
          } catch (error) {
            // 忽略关闭旧连接失败
          }
        }
      }
      if (room.hostGraceTimer) {
        clearTimeout(room.hostGraceTimer);
        room.hostGraceTimer = null;
      }
      client.name = sanitizeName(message.name);
      client.connected = true;
      client.roomCode = room.code;
      client.seat = room.started ? 0 : null;
      room.clients.set(client.id, client);
      room.hostId = client.id;
      room.hostConnected = true;
      room.updatedAt = Date.now();
      send(ws, {
        type: 'resumed',
        code: room.code,
        clientId: client.id,
        hostId: client.id,
        token: room.hostToken,
        players: playersPayload(room),
        started: room.started,
      });
      broadcast(
        room,
        {
          type: 'host-status',
          connected: true,
          hostId: room.hostId,
          players: playersPayload(room),
        },
        client.id,
      );
      console.log(`[room ${room.code}] host resumed`);
      return;
    }

    if (message.type === 'resume-guest') {
      const room = rooms.get(String(message.code ?? ''));
      if (!room) {
        send(ws, { type: 'error', message: '无法恢复房间，房间已关闭' });
        return;
      }
      const previous = Array.from(room.clients.values()).find(
        (member) => member.resumeToken === String(message.token ?? '') && member.id !== room.hostId,
      );
      if (!previous) {
        if (room.started) {
          send(ws, { type: 'error', message: '无法恢复房间，访客凭证已失效' });
          return;
        }
        if (room.clients.size >= 4) {
          send(ws, { type: 'error', message: '房间已满' });
          return;
        }
        client.name = sanitizeName(message.name);
        client.connected = true;
        client.resumeToken = randomUUID();
        client.roomCode = room.code;
        client.seat = null;
        room.clients.set(client.id, client);
        send(ws, {
          type: 'joined',
          code: room.code,
          clientId: client.id,
          hostId: room.hostId,
          token: client.resumeToken,
          players: playersPayload(room),
        });
        broadcast(
          room,
          {
            type: 'room-info',
            players: playersPayload(room),
            started: false,
          },
          client.id,
        );
        console.log(`[room ${room.code}] ${client.name} rejoined before start`);
        return;
      }
      if (previous.id !== client.id) {
        room.clients.delete(previous.id);
        previous.roomCode = null;
        previous.connected = false;
        if (previous.ws) {
          try {
            previous.ws.close();
          } catch (error) {
            // 忽略关闭旧连接失败
          }
        }
      }
      client.name = sanitizeName(message.name || previous.name);
      client.connected = true;
      client.resumeToken = previous.resumeToken;
      client.roomCode = room.code;
      client.seat = previous.seat;
      room.clients.set(client.id, client);
      send(ws, {
        type: 'resumed-guest',
        code: room.code,
        clientId: client.id,
        hostId: room.hostId,
        token: client.resumeToken,
        seat: previous.seat,
        players: playersPayload(room),
        started: room.started,
      });
      broadcast(
        room,
        {
          type: 'room-info',
          players: playersPayload(room),
          started: room.started,
        },
        client.id,
      );
      console.log(`[room ${room.code}] ${client.name} resumed at seat ${previous.seat}`);
      return;
    }

    if (message.type === 'start') {
      const room = findRoom(client);
      if (!room || room.hostId !== client.id) {
        send(ws, { type: 'error', message: '只有房主可以开始' });
        return;
      }
      if (room.started) {
        return;
      }
      if (room.clients.size < 2 || room.clients.size > 4) {
        send(ws, { type: 'error', message: '需要 2-4 人才能开始' });
        return;
      }
      room.started = true;
      room.updatedAt = Date.now();
      let seat = 0;
      for (const member of room.clients.values()) {
        member.seat = seat;
        seat += 1;
      }
      broadcast(room, { type: 'started', players: playersPayload(room) });
      console.log(`[room ${room.code}] started with ${room.clients.size} players`);
      return;
    }

    if (message.type === 'relay') {
      const room = findRoom(client);
      if (!room) {
        return;
      }
      if (message.to) {
        const target = room.clients.get(String(message.to));
        if (target) {
          send(target.ws, { type: 'relay', from: client.id, data: message.data });
        }
        return;
      }
      broadcast(room, { type: 'relay', from: client.id, data: message.data }, client.id);
      return;
    }

    if (message.type === 'leave') {
      const room = findRoom(client);
      if (room && room.hostId === client.id) {
        removeClient(client, { hostLeave: true });
      } else {
        removeClient(client);
      }
    }
  });

  ws.on('close', () => removeClient(client));
  ws.on('error', () => removeClient(client));
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000).unref();

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
});

setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.createdAt < cutoff && room.clients.size === 0) {
      rooms.delete(code);
    }
  }
}, 30 * 60 * 1000).unref();

function lanUrls() {
  const urls = [];
  const interfaces = os.networkInterfaces();
  const physical = Object.keys(interfaces).filter((name) => /^en\d+$/.test(name));
  const candidates = physical.length > 0 ? physical : Object.keys(interfaces);
  const names = ['en0', ...candidates.filter((name) => name !== 'en0')];
  for (const name of names) {
    for (const net of interfaces[name] ?? []) {
      if (
        net.family === 'IPv4' &&
        !net.internal &&
        !net.address.startsWith('169.254.') &&
        !net.address.startsWith('127.')
      ) {
        const url = `http://${net.address}:${PORT}`;
        if (!urls.includes(url)) {
          urls.push(url);
        }
      }
    }
  }
  return urls;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log('海盐折纸 · 局域网服务已启动');
  console.log(`  本机：   http://localhost:${PORT}`);
  const urls = lanUrls();
  for (const url of urls) {
    console.log(`  局域网： ${url}`);
  }
  const preferred = urls[0];
  if (preferred) {
    console.log('  手机扫码打开：');
    qrcode.generate(preferred, { small: true });
  }
  console.log('  手机与电脑连同一个 Wi-Fi，打开上面的局域网地址即可。');
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，可用 LAN_PORT=8788 npm run lan`);
  } else {
    console.error(error);
  }
  process.exit(1);
});