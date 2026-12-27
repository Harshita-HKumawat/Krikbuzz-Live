import { Trophy } from 'lucide-react';

export default function Leaderboard({ leaderboard, currentUserId, loading }) {
  return (
    <section
      aria-label="Prediction leaderboard"
      className="rounded-2xl border border-[#1E2D4A] bg-[#0D1526] p-4 sm:p-5"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white">Live Leaderboard</h2>
        </div>
        <span className="font-mono text-[11px] text-slate-400">{leaderboard.length} fans</span>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-[#121E35]" />
          ))}
        </div>
      ) : leaderboard.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#1E2D4A] py-6 text-center text-xs text-slate-400">
          No predictions yet. Be the first fan on the board!
        </div>
      ) : (
        <div className="space-y-1.5">
          {leaderboard.slice(0, 10).map((entry) => {
            const isMe = currentUserId && entry.userId === currentUserId;
            return (
              <div
                key={entry.userId}
                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                  isMe
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-[#1E2D4A]/60 bg-[#0A1120]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                      entry.rank === 1
                        ? 'bg-amber-400 text-[#0B0F19]'
                        : entry.rank === 2
                        ? 'bg-slate-300 text-[#0B0F19]'
                        : entry.rank === 3
                        ? 'bg-amber-700 text-amber-100'
                        : 'bg-[#16223A] text-slate-300'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {entry.userName} {isMe && <span className="text-emerald-400">(You)</span>}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {entry.exactHits} exact · {entry.adjacentHits} adj · {entry.scoredPredictions}/{entry.totalPredictions} scored
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-sm font-extrabold text-emerald-300">
                  {entry.points} <span className="text-[10px] font-medium text-slate-400">pts</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
