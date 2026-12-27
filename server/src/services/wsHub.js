import { WebSocketServer } from 'ws';
import { Ball } from '../models/Ball.js';
import { env } from '../config/env.js';

class WsHub {
  constructor() {
    this.wss = null;
    /** @type {Map<string, Set<import('ws').WebSocket>>} */
    this.rooms = new Map();
  }

  attach(httpServer) {
    this.wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (request, socket, head) => {
      try {
        const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
        if (url.pathname !== '/ws') {
          socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
          socket.destroy();
          return;
        }

        const origin = request.headers.origin;
        if (origin) {
          const normalized = origin.trim().replace(/\/+$/, '');
          if (!env.allowedOrigins.includes(normalized)) {
            socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
            socket.destroy();
            return;
          }
        }

        const matchId = (url.searchParams.get('matchId') || 'demo').trim();
        const sinceRaw = url.searchParams.get('since');
        const since = sinceRaw !== null && sinceRaw !== '' ? Math.max(0, Number(sinceRaw) || 0) : null;

        this.wss.handleUpgrade(request, socket, head, (ws) => {
          this.handleConnection(ws, matchId, since);
        });
      } catch {
        socket.destroy();
      }
    });

    // Heartbeat to clean up dead connections
    this.heartbeatInterval = setInterval(() => {
      if (!this.wss) return;
      for (const client of this.wss.clients) {
        if (client.isAlive === false) {
          client.terminate();
          continue;
        }
        client.isAlive = false;
        client.ping();
      }
    }, 30000);

    return this.wss;
  }

  async handleConnection(ws, matchId, since) {
    ws.isAlive = true;
    ws.matchId = matchId;
    ws.replaying = true;
    ws.buffer = [];
    ws.lastSentSeq = since ?? 0;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.rooms.get(matchId).add(ws);

    ws.on('close', () => {
      const room = this.rooms.get(matchId);
      if (room) {
        room.delete(ws);
        if (room.size === 0) this.rooms.delete(matchId);
      }
    });

    ws.on('error', () => {
      const room = this.rooms.get(matchId);
      if (room) room.delete(ws);
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          this.sendSafe(ws, { type: 'pong', ts: Date.now() });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    // Replay missed balls strictly before flushing live buffered events
    try {
      const querySince = since !== null ? since : 0;
      if (since !== null) {
        const missedBalls = await Ball.find({ matchId, seq: { $gt: querySince } })
          .sort({ seq: 1 })
          .lean();

        for (const ball of missedBalls) {
          this.sendSafe(ws, {
            type: 'ball',
            seq: ball.seq,
            replayed: true,
            ball: formatBallPayload(ball),
          });
          if (ball.seq > ws.lastSentSeq) ws.lastSentSeq = ball.seq;
        }
      }

      // Flush any live messages buffered while replay was running
      // Sort ball events by seq to preserve strict monotonic order and deduplicate
      const ballEvents = ws.buffer
        .filter((evt) => evt.type === 'ball')
        .sort((a, b) => a.seq - b.seq);
      const otherEvents = ws.buffer.filter((evt) => evt.type !== 'ball');

      for (const evt of ballEvents) {
        if (evt.seq > ws.lastSentSeq) {
          this.sendSafe(ws, evt);
          ws.lastSentSeq = evt.seq;
        }
      }
      for (const evt of otherEvents) {
        this.sendSafe(ws, evt);
      }

      ws.buffer = [];
      ws.replaying = false;

      this.sendSafe(ws, {
        type: 'replay_complete',
        matchId,
        lastSeq: ws.lastSentSeq,
      });
    } catch (err) {
      ws.replaying = false;
      ws.buffer = [];
      this.sendSafe(ws, {
        type: 'error',
        message: 'Failed to replay missed events',
      });
      console.error('[WS] Replay error:', err.message);
    }
  }

  sendSafe(ws, payload) {
    if (ws.readyState === 1 /* OPEN */) {
      ws.send(JSON.stringify(payload));
    }
  }

  broadcastToMatch(matchId, payload) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    for (const ws of room) {
      if (ws.readyState !== 1) continue;
      if (ws.replaying) {
        // Buffer live events until replay finishes to guarantee replay-before-live
        ws.buffer.push(payload);
      } else {
        if (payload.type === 'ball') {
          if (payload.seq > ws.lastSentSeq) {
            this.sendSafe(ws, payload);
            ws.lastSentSeq = payload.seq;
          }
        } else {
          this.sendSafe(ws, payload);
        }
      }
    }
  }

  broadcastBall(matchId, ballDoc, matchSummary = null) {
    const payload = {
      type: 'ball',
      seq: ballDoc.seq,
      replayed: false,
      ball: formatBallPayload(ballDoc),
      ...(matchSummary ? { match: matchSummary } : {}),
    };
    this.broadcastToMatch(matchId, payload);
  }

  broadcastCommentary(matchId, seq, commentary, commentarySource) {
    this.broadcastToMatch(matchId, {
      type: 'commentary',
      seq,
      commentary,
      commentarySource,
    });
  }

  broadcastChat(matchId, chatMessage) {
    this.broadcastToMatch(matchId, {
      type: 'chat',
      message: chatMessage,
    });
  }

  broadcastLeaderboard(matchId, leaderboard) {
    this.broadcastToMatch(matchId, {
      type: 'leaderboard',
      leaderboard,
    });
  }

  getClientCount(matchId) {
    return this.rooms.get(matchId)?.size || 0;
  }

  close() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
  }
}

export function formatBallPayload(ball) {
  return {
    id: ball._id?.toString?.() || ball.id,
    matchId: ball.matchId,
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    overLabel: ball.overLabel,
    isLegal: ball.isLegal,
    runsOffBat: ball.runsOffBat,
    extraType: ball.extraType,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    dismissedBatter: ball.dismissedBatter,
    batter: ball.batter,
    nonStriker: ball.nonStriker,
    bowler: ball.bowler,
    scoreAfter: ball.scoreAfter,
    commentary: ball.commentary || '',
    commentarySource: ball.commentarySource || 'pending',
    createdAt: ball.createdAt,
  };
}

export const wsHub = new WsHub();
