import { Sparkles, ListOrdered } from 'lucide-react';

function getOutcomeChip(ball) {
  if (ball.isWicket) return { label: 'W', cls: 'bg-rose-500 text-white' };
  if (ball.extraType === 'wide') return { label: 'WD', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' };
  if (ball.extraType === 'noball') return { label: 'NB', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' };
  if (ball.extraType === 'bye') return { label: `${ball.extraRuns}B`, cls: 'bg-slate-700 text-slate-200' };
  if (ball.extraType === 'legbye') return { label: `${ball.extraRuns}LB`, cls: 'bg-slate-700 text-slate-200' };
  if (ball.runsOffBat === 6) return { label: '6', cls: 'bg-emerald-500 text-[#04120B] font-extrabold' };
  if (ball.runsOffBat === 4) return { label: '4', cls: 'bg-sky-500 text-white font-bold' };
  return { label: String(ball.totalRuns), cls: 'bg-[#16223A] text-slate-200 border border-[#243656]' };
}

export default function BallFeed({ balls, loading }) {
  return (
    <section
      aria-label="Ball-by-ball commentary"
      className="flex flex-col rounded-2xl border border-[#1E2D4A] bg-[#0D1526] overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[#1E2D4A] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Ball-by-Ball Commentary</h2>
        </div>
        <span className="font-mono text-xs text-slate-400">{balls.length} deliveries</span>
      </div>

      <div className="max-h-[460px] divide-y divide-[#1E2D4A]/60 overflow-y-auto px-4 sm:px-5">
        {loading ? (
          <div className="space-y-3 py-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-[#121E35]" />
            ))}
          </div>
        ) : balls.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-medium text-slate-300">No deliveries yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Live balls will stream automatically every 3 seconds.
            </p>
          </div>
        ) : (
          balls.map((ball) => {
            const chip = getOutcomeChip(ball);
            return (
              <article key={ball.seq} className="flex gap-3 py-3.5 animate-slide-in-ball">
                <div className="flex shrink-0 flex-col items-center gap-1 pt-0.5">
                  <span className="font-mono text-xs font-bold text-slate-300">{ball.overLabel}</span>
                  <span
                    className={`inline-flex h-7 min-w-[2rem] items-center justify-center rounded-full px-1.5 font-mono text-xs ${chip.cls}`}
                  >
                    {chip.label}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-200">
                      {ball.bowler} <span className="font-normal text-slate-500">to</span> {ball.batter}
                    </p>
                    <div className="flex items-center gap-2">
                      {ball.commentarySource === 'gemini' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <Sparkles className="h-2.5 w-2.5" />
                          Gemini
                        </span>
                      )}
                      <span className="font-mono text-[10px] text-slate-500">#{ball.seq}</span>
                    </div>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-300">
                    {ball.commentary ? (
                      ball.commentary
                    ) : (
                      <span className="italic text-slate-500">Generating commentary...</span>
                    )}
                  </p>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
