import http from "node:http";
import { isIP } from "node:net";
import { AccountAuthService } from "./accountAuth";
import { WebSocketServer, WebSocket } from "ws";
import {
  MAX_COOP_PLAYERS,
  generateRoomCode,
  normalizeRoomCode,
  type WsClientToServerMsg,
  type WsServerToClientMsg,
} from "../src/net/protocol";

interface ConnectedPeer {
  id: string;
  name: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface CoopRoom {
  code: string;
  hostId: string;
  members: Map<string, ConnectedPeer>;
  createdAt: number;
}

export interface RunningCoopServer {
  port: number;
  rooms: Map<string, CoopRoom>;
  close: () => Promise<void>;
}

export interface CoopServerOptions {
  accountStorePath?: string;
  allowedOrigins?: string[];
  trustProxy?: boolean;
}

function readRequestBody(req: http.IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > 8_192) tooLarge = true;
      else if (!tooLarge) chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Request body is too large."), { statusCode: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Invalid JSON request body."), { statusCode: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  const normalized = address.startsWith("::ffff:") ? address.slice(7) : address;
  return normalized === "::1" || (isIP(normalized) === 4 && normalized.startsWith("127."));
}

function bearerToken(req: http.IncomingMessage): string | null {
  const value = req.headers.authorization;
  const match = typeof value === "string" ? /^Bearer ([A-Za-z0-9_-]{32,64})$/.exec(value) : null;
  return match?.[1] ?? null;
}

/**
 * Dedicated Node.js WebSocket Co-op Room Server for PIXTEL:
 * - Hosts hundreds of concurrent 2-4 player rooms (`6`-char codes) with <1ms packet relay.
 * - Exposes `/health` JSON status for cloud hosts (Render, Railway, Fly.io, Docker, VPS).
 */
export function startCoopServer(
  port = 8787,
  host = "0.0.0.0",
  options: CoopServerOptions = {}
): Promise<RunningCoopServer> {
  const auth = AccountAuthService.open(
    options.accountStorePath ?? process.env.PIXTEL_ACCOUNT_STORE ?? ".data/accounts.json"
  );
  const allowedOrigins = new Set(
    options.allowedOrigins ??
      (process.env.PIXTEL_ALLOWED_ORIGINS ?? "")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
  );
  const trustProxy = options.trustProxy ?? process.env.PIXTEL_TRUST_PROXY === "1";
  const rooms = new Map<string, CoopRoom>();
  const authRateLimits = new Map<string, { failures: number; resetAt: number }>();
  let nextSeq = 1;

  const httpServer = http.createServer((req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const origin = req.headers.origin;
    const sameOrigin =
      typeof origin === "string" &&
      (() => {
        try {
          return new URL(origin).host === req.headers.host;
        } catch {
          return false;
        }
      })();
    const originAllowed =
      typeof origin !== "string" || sameOrigin || allowedOrigins.has(origin);

    if (typeof origin === "string" && originAllowed) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS" && req.url?.startsWith("/api/auth/")) {
      if (!originAllowed) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.writeHead(204).end();
      return;
    }
    if (req.url?.startsWith("/api/auth/") && !originAllowed) {
      res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Origin is not allowed." }));
      return;
    }

    const secureRequest =
      Boolean((req.socket as typeof req.socket & { encrypted?: boolean }).encrypted) ||
      (trustProxy && req.headers["x-forwarded-proto"] === "https") ||
      isLoopbackAddress(req.socket.remoteAddress);
    const respond = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };

    if (req.url?.startsWith("/api/auth/")) {
      if (!secureRequest) {
        respond(426, { error: "Tài khoản chỉ được sử dụng qua HTTPS." });
        return;
      }
      void auth.then(async (service) => {
        const path = req.url?.split("?")[0];
        try {
          if (req.method === "POST" && (path === "/api/auth/register" || path === "/api/auth/login")) {
            const ip = req.socket.remoteAddress ?? "unknown";
            let limit = authRateLimits.get(ip);
            if (!limit || limit.resetAt <= Date.now()) {
              limit = { failures: 0, resetAt: Date.now() + 15 * 60 * 1000 };
              authRateLimits.set(ip, limit);
            }
            if (limit.failures >= 8) {
              respond(429, { error: "Quá nhiều lần thử. Vui lòng chờ 15 phút rồi thử lại." });
              return;
            }
            const body = (await readRequestBody(req)) as { username?: unknown; password?: unknown };
            let session;
            try {
              session =
                path === "/api/auth/register"
                  ? await service.register(body?.username, body?.password)
                  : await service.login(body?.username, body?.password);
            } catch (error) {
              limit.failures += 1;
              throw error;
            }
            authRateLimits.delete(ip);
            respond(path.endsWith("register") ? 201 : 200, session);
            return;
          }
          if (req.method === "GET" && path === "/api/auth/me") {
            const account = service.authenticate(bearerToken(req));
            if (!account) {
              respond(401, { error: "Phiên đăng nhập đã hết hạn." });
              return;
            }
            respond(200, account);
            return;
          }
          if (req.method === "POST" && path === "/api/auth/logout") {
            service.logout(bearerToken(req));
            res.writeHead(204).end();
            return;
          }
          respond(404, { error: "Not found." });
        } catch (error) {
          const status = (error as Error & { statusCode?: number }).statusCode ?? 400;
          const message = error instanceof Error ? error.message : "Account request failed.";
          respond(status, { error: message });
        }
      });
      return;
    }

    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.url === "/health" || req.url === "/") {
      let totalPlayers = 0;
      for (const r of rooms.values()) totalPlayers += r.members.size;
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          service: "pixtel-coop-server",
          status: "ok",
          activeRooms: rooms.size,
          onlinePlayers: totalPlayers,
        })
      );
      return;
    }
    res.writeHead(404);
    res.end("Not found");
  });

  const wss = new WebSocketServer({ server: httpServer });

  const sendTo = (ws: WebSocket, msg: WsServerToClientMsg) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  };

  const removePeerFromRoom = (peer: ConnectedPeer) => {
    if (!peer.roomCode) return;
    const code = peer.roomCode;
    peer.roomCode = null;
    const room = rooms.get(code);
    if (!room) return;

    room.members.delete(peer.id);
    if (room.members.size === 0) {
      rooms.delete(code);
      return;
    }

    if (room.hostId === peer.id) {
      const nextHost = room.members.keys().next().value as string;
      room.hostId = nextHost;
    }

    for (const member of room.members.values()) {
      sendTo(member.ws, {
        op: "peer_left",
        clientId: peer.id,
        newHostId: room.hostId,
        memberCount: room.members.size,
      });
    }
  };

  wss.on("connection", (ws) => {
    const peer: ConnectedPeer = {
      id: `c_${nextSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      name: "Lữ Khách",
      ws,
      roomCode: null,
    };

    ws.on("message", (raw) => {
      let msg: WsClientToServerMsg;
      try {
        msg = JSON.parse(String(raw)) as WsClientToServerMsg;
      } catch {
        return;
      }

      if (msg.op === "create_room") {
        removePeerFromRoom(peer);
        peer.name = (msg.name || "Chủ Phòng").slice(0, 16);
        let code = normalizeRoomCode(msg.roomCode || generateRoomCode(6));
        if (code.length < 4 || rooms.has(code)) {
          code = generateRoomCode(6);
        }
        const room: CoopRoom = {
          code,
          hostId: peer.id,
          members: new Map([[peer.id, peer]]),
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        peer.roomCode = code;
        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: true,
          hostId: peer.id,
          memberCount: 1,
        });
        return;
      }

      if (msg.op === "join_room") {
        removePeerFromRoom(peer);
        peer.name = (msg.name || "Đồng Đội").slice(0, 16);
        const code = normalizeRoomCode(msg.roomCode);
        const room = rooms.get(code);
        if (!room) {
          sendTo(ws, { op: "error", message: `Phòng [${code}] không tồn tại!` });
          return;
        }
        if (room.members.size >= MAX_COOP_PLAYERS) {
          sendTo(ws, {
            op: "error",
            message: `Phòng [${code}] đã đầy (${MAX_COOP_PLAYERS}/${MAX_COOP_PLAYERS})!`,
          });
          return;
        }

        room.members.set(peer.id, peer);
        peer.roomCode = code;

        sendTo(ws, {
          op: "room_ready",
          roomCode: code,
          clientId: peer.id,
          isHost: false,
          hostId: room.hostId,
          memberCount: room.members.size,
        });

        for (const member of room.members.values()) {
          if (member.id !== peer.id) {
            sendTo(member.ws, {
              op: "peer_joined",
              clientId: peer.id,
              name: peer.name,
              memberCount: room.members.size,
            });
          }
        }
        return;
      }

      if (msg.op === "leave_room") {
        removePeerFromRoom(peer);
        return;
      }

      if (msg.op === "relay") {
        if (!peer.roomCode) return;
        const room = rooms.get(peer.roomCode);
        if (!room) return;

        if (msg.targetId) {
          const target = room.members.get(msg.targetId);
          if (target && target.id !== peer.id) {
            sendTo(target.ws, { op: "relay", fromId: peer.id, packet: msg.packet });
          }
        } else {
          for (const member of room.members.values()) {
            if (member.id !== peer.id) {
              sendTo(member.ws, { op: "relay", fromId: peer.id, packet: msg.packet });
            }
          }
        }
      }
    });

    ws.on("close", () => removePeerFromRoom(peer));
    ws.on("error", () => removePeerFromRoom(peer));
  });

  return auth.then(() => new Promise((resolve) => {
    httpServer.listen(port, host, () => {
      const addr = httpServer.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      resolve({
        port: actualPort,
        rooms,
        close: () =>
          new Promise<void>((resClose) => {
            for (const client of wss.clients) {
              client.terminate();
            }
            wss.close(() => {
              httpServer.close(() => resClose());
            });
          }),
      });
    });
  }));
}

// Run standalone when executed via `npm run server`
const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("coopServer.ts") || process.argv[1].endsWith("coopServer.js"));

if (isDirectRun || process.env.PIXTEL_RUN_SERVER === "1") {
  const envPort = Number(process.env.PORT || 8787);
  startCoopServer(envPort).then((srv) => {
    console.log(`========================================================`);
    console.log(`  PIXTEL DEDICATED CO-OP SERVER ONLINE`);
    console.log(`  WebSocket: ws://0.0.0.0:${srv.port}`);
    console.log(`  Health:    http://127.0.0.1:${srv.port}/health`);
    console.log(`========================================================`);
  });
}
