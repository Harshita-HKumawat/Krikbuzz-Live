import { Activity, MapPin, Target, Trophy } from 'lucide-react';

function getBallBadgeStyle(ball) {
  if (ball.isWicket) return 'bg-rose-500 text-white border-rose-400';
  if (ball.runsOffBat === 6) return 'bg-emerald-500 text-[#04120B] border-emerald-300 font-extrabold';
  if (ball.runsOffBat === 4) return 'bg-sky-500 text-white border-sky-300 font-bold';
  if (ball.extraType === 'wide' || ball.extraType === 'noball') {
    return 'bg-amber-500/25 text-amber-300 border-amber-500/40';
  }
  if (ball.totalRuns === 0) return 'bg-[#121E35] text-slate-400 border-[#243656]';
  return 'bg-[#162844] text-slate-100 border-[#2B436B]';
}

function getBallShortLabel(ball) {
  if (ball.isWicket) return 'W';
  if (ball.extraType === 'wide') return ball.extraRuns > 1 ? `${ball.extraRuns}WD` : 'WD';
  if (ball.extraType === 'noball') return ball.runsOffBat > 0 ? `${ball.runsOffBat}NB` : 'NB';
  if (ball.extraType === 'bye') return `${ball.extraRuns}B`;
  if (ball.extraType === 'legbye') return `${ball.extraRuns}LB`;
  return String(ball.totalRuns);
}

export default function Scoreboard({ match, recentBalls }) {
  if (!match) {
    return (
      <section className="animate-pulse rounded-2xl border border-[#1E2D4A] bg-[#0D1526] p-6">
        <div className="h-5 w-48 rounded bg-[#16223A]" />
        <div className="mt-4 h-12 w-64 rounded bg-[#16223A]" />
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="h-20 rounded-xl bg-[#121E35]" />
          <div className="h-20 rounded-xl bg-[#121E35]" />
        </div>
      </section>
    );
  }

  const { score, currentBatters = [], currentBowler, inningsSummaries = [] } = match;
  const firstInnings = inningsSummaries.find((i) => i.inningsNumber === 1);
  const recentStrip = recentBalls.slice(0, 12).reverse();

  return (
    <section
      aria-label="Live match scoreboard"
      className="relative overflow-hidden rounded-2xl border border-[#1E2D4A] bg-gradient-to-br from-[#0D172B] via-[#0B1324] to-[#08101E] p-4 shadow-xl shadow-black/40 sm:p-6"
    >
      {/* Subtle emerald stadium glow */}
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative flex flex-wrap items-start justify-between gap-4 border-b border-[#1E2D4A]/80 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
              {match.format}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-500" />
              {match.venue}
            </span>
            <span className="font-mono text-[11px] text-slate-500">ID: {match.matchId}</span>
          </div>
          <h1 className="mt-1.5 text-base font-bold text-white sm:text-xl">{match.title}</h1>
        </div>

        <div className="flex items-center gap-2">
          {match.status === 'completed' ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
              <Trophy className="h-3.5 w-3.5" />
              Completed
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Activity className="h-3.5 w-3.5" />
              Innings {match.currentInnings} Live
            </span>
          )}
        </div>
      </div>

      {/* Main Score Row */}
      <div className="relative mt-5 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-lg font-bold tracking-wide text-emerald-400 sm:text-2xl">
              {score.battingTeam}
            </span>
            <span className="font-mono text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
              {score.runs}/{score.wickets}
            </span>
            <span className="font-mono text-lg font-semibold text-slate-300 sm:text-xl">
              ({score.overs} ov)
            </span>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 sm:text-sm">
            <span>
              CRR:{' '}
              <strong className="font-mono text-emerald-300">{Number(score.runRate || 0).toFixed(2)}</strong>
            </span>
            {match.target && (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Target className="h-3.5 w-3.5" />
                Target: <strong className="font-mono">{match.target}</strong>
                {score.requiredRunRate !== null && (
                  <span className="text-slate-300">
                    {' '}
                    (RRR <strong className="font-mono text-amber-200">{score.requiredRunRate.toFixed(2)}</strong>)
                  </span>
                )}
              </span>
            )}
            <span className="text-slate-400">
              Extras: <strong className="font-mono text-slate-200">{score.extras?.total || 0}</strong>{' '}
              <span className="text-xs text-slate-500">
                (W {score.extras?.wides || 0}, NB {score.extras?.noBalls || 0}, B {score.extras?.byes || 0}, LB {score.extras?.legByes || 0})
              </span>
            </span>
          </div>

          {match.currentInnings === 2 && firstInnings && (
            <p className="mt-1.5 text-xs text-slate-400">
              1st Innings: {firstInnings.battingTeam} {firstInnings.runs}/{firstInnings.wickets} ({firstInnings.overs} ov)
            </p>
          )}
          {match.resultText && (
            <p className="mt-2 inline-block rounded-lg bg-emerald-500/15 px-3 py-1 text-sm font-semibold text-emerald-300">
              {match.resultText}
            </p>
          )}
        </div>

        {/* Last Seq & Recent Balls */}
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <span className="font-mono text-[11px] uppercase tracking-wider text-slate-500">
            Seq #{match.lastSeq} · Recent Deliveries
          </span>
          <div className="flex flex-wrap gap-1.5" aria-label="Recent deliveries">
            {recentStrip.length === 0 ? (
              <span className="text-xs text-slate-500">Waiting for first delivery...</span>
            ) : (
              recentStrip.map((b) => (
                <span
                  key={b.seq}
                  title={`Over ${b.overLabel}: ${b.commentary || `${b.totalRuns} runs`}`}
                  className={`inline-flex h-8 min-w-[2rem] items-center justify-center rounded-full border px-1.5 font-mono text-xs ${getBallBadgeStyle(b)}`}
                >
                  {getBallShortLabel(b)}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Batting & Bowling Details */}
      <div className="relative mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* Current Batters */}
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0A1120]/90 p-3.5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Batter</span>
            <div className="flex gap-4 font-mono">
              <span className="w-12 text-right">R (B)</span>
              <span className="w-10 text-right">4s/6s</span>
              <span className="w-12 text-right">SR</span>
            </div>
          </div>
          <div className="space-y-2">
            {currentBatters.map((batter, idx) => {
              const sr = batter.balls > 0 ? ((batter.runs / batter.balls) * 100).toFixed(1) : '0.0';
              return (
                <div key={`${batter.name}-${idx}`} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2 truncate pr-2">
                    <span className="truncate font-semibold text-white">
                      {batter.name || '—'}
                    </span>
                    {batter.isOnStrike && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" title="On strike" />
                    )}
                  </div>
                  <div className="flex shrink-0 gap-4 font-mono text-xs sm:text-sm">
                    <span className="w-12 text-right font-bold text-emerald-300">
                      {batter.runs || 0}
                      <span className="font-normal text-slate-400">({batter.balls || 0})</span>
                    </span>
                    <span className="w-10 text-right text-slate-300">
                      {batter.fours || 0}/{batter.sixes || 0}
                    </span>
                    <span className="w-12 text-right text-slate-400">{sr}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Current Bowler */}
        <div className="rounded-xl border border-[#1E2D4A] bg-[#0A1120]/90 p-3.5">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Bowler</span>
            <div className="flex gap-4 font-mono">
              <span className="w-8 text-right">O</span>
              <span className="w-8 text-right">R</span>
              <span className="w-6 text-right">W</span>
              <span className="w-12 text-right">ECO</span>
            </div>
          </div>
          {currentBowler ? (
            <div className="flex items-center justify-between pt-1 text-sm">
              <span className="truncate pr-2 font-semibold text-white">
                {currentBowler.name || '—'}
              </span>
              <div className="flex shrink-0 gap-4 font-mono text-xs sm:text-sm">
                <span className="w-8 text-right text-slate-300">{currentBowler.overs || '0.0'}</span>
                <span className="w-8 text-right text-slate-300">{currentBowler.runs || 0}</span>
                <span className="w-6 text-right font-bold text-rose-400">{currentBowler.wickets || 0}</span>
                <span className="w-12 text-right text-emerald-300">
                  {Number(currentBowler.economy || 0).toFixed(2)}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">No active bowler</p>
          )}
          <div className="mt-3 flex items-center justify-between border-t border-[#1E2D4A]/70 pt-2 text-[11px] text-slate-400">
            <span>
              Next open over to predict:{' '}
              <strong className="font-mono text-emerald-300">
                {match.nextOpenOver ? `Over ${match.nextOpenOver}` : 'Closed'}
              </strong>
            </span>
            <span className="font-mono text-slate-500">
              {match.oversLimit} ov limit
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
