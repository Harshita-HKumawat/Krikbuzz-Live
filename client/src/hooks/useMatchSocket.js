import { useEffect, useRef, useState } from 'react';
import { getWsUrl } from '../services/api';

/**
 * Connects to /ws?matchId=demo&since=<seq> with automatic reconnection and replay.
 */
export function useMatchSocket({
  matchId,
  initialSinceRef,
  onBall,
  onCommentary,
  onChat,
  onLeaderboard,
  onMatchReset,
}) {
  const [status, setStatus] = useState('connecting');
  const handlersRef = useRef({ onBall, onCommentary, onChat, onLeaderboard, onMatchReset });

  useEffect(() => {
    handlersRef.current = { onBall, onCommentary, onChat, onLeaderboard, onMatchReset };
  }, [onBall, onCommentary, onChat, onLeaderboard, onMatchReset]);

  useEffect(() => {
    if (!matchId) return;

    let ws = null;
    let reconnectTimer = null;
    let attempt = 0;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');

      const since = initialSinceRef?.current ?? 0;
      const url = getWsUrl(matchId, since);
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (unmounted) return;
        attempt = 0;
        setStatus('connected');
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const data = JSON.parse(event.data);
          switch (data.type) {
            case 'ball':
              if (data.seq && initialSinceRef && data.seq > initialSinceRef.current) {
                initialSinceRef.current = data.seq;
              }
              handlersRef.current.onBall?.(data);
              break;
            case 'commentary':
              handlersRef.current.onCommentary?.(data);
              break;
            case 'chat':
              handlersRef.current.onChat?.(data.message);
              break;
            case 'leaderboard':
              handlersRef.current.onLeaderboard?.(data.leaderboard);
              break;
            case 'match_reset':
              if (initialSinceRef) initialSinceRef.current = 0;
              handlersRef.current.onMatchReset?.(data.match);
              break;
            default:
              break;
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setStatus('disconnected');
        attempt += 1;
        const delay = Math.min(1000 * Math.pow(1.6, attempt), 8000);
        reconnectTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) ws.close();
    };
  }, [matchId, initialSinceRef]);

  return { status };
}
