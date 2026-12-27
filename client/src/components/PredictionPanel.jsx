import { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Target, AlertCircle } from 'lucide-react';
import { api } from '../services/api';

const BUCKETS = [
  { id: '0-5', label: '0-5', hint: 'Tight over' },
  { id: '6-10', label: '6-10', hint: 'Balanced' },
  { id: '11+', label: '11+', hint: 'Big over' },
];

export default function PredictionPanel({
  match,
  user,
  token,
  myPredictions,
  onPredicted,
  onOpenAuth,
}) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const nextOver = match?.nextOpenOver;
  const currentInnings = match?.currentInnings || 1;

  useEffect(() => {
    setError('');
    setSuccess('');
  }, [user?.id, nextOver, currentInnings]);
  const alreadyPredictedForNext = nextOver
    ? myPredictions.find((p) => p.innings === currentInnings && p.over === nextOver)
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!nextOver) return;

    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await api.submitPrediction(
        match.matchId,
        { innings: currentInnings, over: nextOver, bucket: selectedBucket },
        token
      );
      setSuccess(`Locked in! Predicted ${selectedBucket} runs for Over ${nextOver}.`);
      onPredicted?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Next over prediction"
      className="rounded-2xl border border-[#1E2D4A] bg-[#0D1526] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Predict Next Over</h2>
        </div>
        <span className="rounded-full border border-[#1E2D4A] bg-[#121E35] px-2.5 py-0.5 text-[10px] font-semibold text-slate-300">
          10 pts exact · 3 pts adjacent
        </span>
      </div>

      {!nextOver || match?.status === 'completed' ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs text-amber-200">
          <Lock className="h-4 w-4 shrink-0" />
          Predictions are closed for this innings.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>
              Innings <strong className="font-mono">{currentInnings}</strong> · Over{' '}
              <strong className="font-mono text-emerald-300">{nextOver}</strong>
            </span>
            {alreadyPredictedForNext ? (
              <span className="inline-flex items-center gap-1 text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submitted: {alreadyPredictedForNext.bucket}
              </span>
            ) : (
              <span className="text-slate-400">Locks when over starts</span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Runs bucket">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={Boolean(alreadyPredictedForNext)}
                  onClick={() => setSelectedBucket(b.id)}
                  className={`flex flex-col items-center rounded-xl border px-2 py-2.5 transition focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
                    active
                      ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                      : 'border-[#1E2D4A] bg-[#0A1120] text-slate-300 hover:border-[#2E436A]'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <span className="font-mono text-sm font-bold">{b.label}</span>
                  <span className="text-[10px] text-slate-400">{b.hint}</span>
                </button>
              );
            })}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-300" role="alert">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-300" role="status">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || Boolean(alreadyPredictedForNext)}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-[#04120B] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-[#1E2D4A] disabled:text-slate-400"
          >
            {!user
              ? 'Log in to Predict'
              : alreadyPredictedForNext
              ? `Predicted ${alreadyPredictedForNext.bucket} for Over ${nextOver}`
              : submitting
              ? 'Submitting...'
              : `Lock Prediction (${selectedBucket} runs)`}
          </button>
        </form>
      )}

      {user && myPredictions.length > 0 && (
        <div className="mt-4 border-t border-[#1E2D4A]/80 pt-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Your Recent Picks
          </p>
          <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
            {myPredictions.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg bg-[#0A1120] px-2.5 py-1.5 text-xs"
              >
                <span className="font-mono text-slate-300">
                  Inn {p.innings} · Ov {p.over}: <strong className="text-white">{p.bucket}</strong>
                </span>
                {p.status === 'scored' ? (
                  <span
                    className={`font-mono font-bold ${
                      p.points === 10
                        ? 'text-emerald-400'
                        : p.points === 3
                        ? 'text-amber-300'
                        : 'text-slate-500'
                    }`}
                  >
                    +{p.points} pts ({p.actualRuns}r)
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Pending</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
