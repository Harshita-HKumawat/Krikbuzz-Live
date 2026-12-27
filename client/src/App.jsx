import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { api } from './services/api';
import { useAuth } from './context/AuthContext';
import { useMatchSocket } from './hooks/useMatchSocket';
import Navbar from './components/Navbar';
import Scoreboard from './components/Scoreboard';
import BallFeed from './components/BallFeed';
import PredictionPanel from './components/PredictionPanel';
import Leaderboard from './components/Leaderboard';
import FanChat from './components/FanChat';
import AskMatch from './components/AskMatch';
import AdminControls from './components/AdminControls';
import AuthModal from './components/AuthModal';

const MATCH_ID = 'demo';

export default function App() {
  const { user, token, logout } = useAuth();
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [myPredictions, setMyPredictions] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const lastSeqRef = useRef(0);

  const refreshMyPredictions = useCallback(async () => {
    if (!token) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(MATCH_ID, token);
      setMyPredictions(res.predictions || []);
    } catch {
      // Non-fatal
    }
  }, [token]);

  const loadInitialState = useCallback(async () => {
    setError('');
    setLoading(true);
    try {
      const [matchesRes, ballsRes, lbRes, chatRes] = await Promise.all([
        api.getMatches(),
        api.getBalls(MATCH_ID),
        api.getLeaderboard(MATCH_ID),
        api.getChat(MATCH_ID),
      ]);

      const demoMatch =
        matchesRes.matches?.find((m) => m.matchId === MATCH_ID) || matchesRes.matches?.[0] || null;
      setMatch(demoMatch);

      const loadedBalls = ballsRes.balls || [];
      const latestSeq = loadedBalls.length > 0 ? loadedBalls[loadedBalls.length - 1].seq : 0;
      lastSeqRef.current = Math.max(lastSeqRef.current, latestSeq, demoMatch?.lastSeq || 0);
      setBalls([...loadedBalls].reverse());

      setLeaderboard(lbRes.leaderboard || []);
      setChatMessages(chatRes.messages || []);
    } catch (err) {
      setError(err.message || 'Unable to connect to Krikbuzz Live server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitialState();
  }, [loadInitialState]);

  useEffect(() => {
    refreshMyPredictions();
  }, [refreshMyPredictions]);

  const handleBall = useCallback(
    (event) => {
      const newBall = event.ball;
      if (!newBall) return;

      setBalls((prev) => {
        if (prev.some((b) => b.seq === newBall.seq)) return prev;
        return [newBall, ...prev].sort((a, b) => b.seq - a.seq);
      });

      if (event.match) {
        setMatch(event.match);
      } else {
        // Replayed ball without full match snapshot: refresh match summary
        api
          .getMatches()
          .then((res) => {
            const m = res.matches?.find((x) => x.matchId === MATCH_ID);
            if (m) setMatch(m);
          })
          .catch(() => {});
      }

      if (newBall.isLegal && newBall.scoreAfter?.legalBalls % 6 === 0) {
        refreshMyPredictions();
      }
    },
    [refreshMyPredictions]
  );

  const handleCommentary = useCallback((event) => {
    setBalls((prev) =>
      prev.map((b) =>
        b.seq === event.seq
          ? { ...b, commentary: event.commentary, commentarySource: event.commentarySource }
          : b
      )
    );
  }, []);

  const handleChat = useCallback((msg) => {
    if (!msg) return;
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg];
    });
  }, []);

  const handleLeaderboard = useCallback(
    (nextLeaderboard) => {
      if (Array.isArray(nextLeaderboard)) {
        setLeaderboard(nextLeaderboard);
      }
      refreshMyPredictions();
    },
    [refreshMyPredictions]
  );

  const handleMatchReset = useCallback((nextMatch) => {
    setMatch(nextMatch);
    setBalls([]);
    setMyPredictions([]);
    setLeaderboard([]);
  }, []);

  const { status: wsStatus } = useMatchSocket({
    matchId: MATCH_ID,
    initialSinceRef: lastSeqRef,
    onBall: handleBall,
    onCommentary: handleCommentary,
    onChat: handleChat,
    onLeaderboard: handleLeaderboard,
    onMatchReset: handleMatchReset,
  });

  return (
    <div className="min-h-screen bg-[#060B14] text-slate-100">
      <Navbar
        user={user}
        wsStatus={wsStatus}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={logout}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        {error && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadInitialState}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/40 px-3 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        <Scoreboard match={match} recentBalls={balls} />

        {user?.role === 'admin' && <AdminControls matchId={MATCH_ID} token={token} />}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Primary Column: Commentary + Ask the Match */}
          <div className="space-y-5 lg:col-span-7">
            <BallFeed balls={balls} loading={loading} />
            <AskMatch matchId={MATCH_ID} />
          </div>

          {/* Secondary Column: Predictions + Leaderboard + Chat */}
          <div className="space-y-5 lg:col-span-5">
            <PredictionPanel
              match={match}
              user={user}
              token={token}
              myPredictions={myPredictions}
              onPredicted={refreshMyPredictions}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
            <Leaderboard
              leaderboard={leaderboard}
              currentUserId={user?.id}
              loading={loading}
            />
            <FanChat
              matchId={MATCH_ID}
              messages={chatMessages}
              user={user}
              token={token}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          </div>
        </div>
      </main>

      <footer className="mt-8 border-t border-[#1E2D4A]/60 py-5 text-center text-xs text-slate-500">
        Krikbuzz Live · Real-Time Cricket Match Centre with AI · WebSocket + MongoDB + Gemini
      </footer>

      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
