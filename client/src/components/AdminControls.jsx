import { useState } from 'react';
import { RotateCcw, ShieldCheck, Zap } from 'lucide-react';
import { api } from '../services/api';

const QUICK_DELIVERIES = [
  { label: 'Dot (0)', payload: { runsOffBat: 0 } },
  { label: '1 Run', payload: { runsOffBat: 1 } },
  { label: '4!', payload: { runsOffBat: 4 } },
  { label: '6!', payload: { runsOffBat: 6 } },
  { label: 'Wicket', payload: { isWicket: true, wicketType: 'caught' } },
  { label: 'Wide', payload: { extraType: 'wide', extraRuns: 1 } },
  { label: 'No Ball', payload: { extraType: 'noball', extraRuns: 1, runsOffBat: 1 } },
  { label: 'Random', payload: {} },
];

export default function AdminControls({ matchId, token }) {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  const trigger = async (label, payload) => {
    setBusy(true);
    setStatusMsg('');
    try {
      await api.simulate(matchId, payload, token);
      setStatusMsg(`Triggered: ${label}`);
    } catch (err) {
      setStatusMsg(`Error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="Admin simulator controls"
      className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
            Admin Match Simulator
          </h2>
        </div>
        {statusMsg && <span className="font-mono text-[11px] text-amber-200">{statusMsg}</span>}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK_DELIVERIES.map((btn) => (
          <button
            key={btn.label}
            type="button"
            disabled={busy}
            onClick={() => trigger(btn.label, btn.payload)}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-[#0D1526] px-2.5 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Zap className="h-3 w-3 text-amber-400" />
            {btn.label}
          </button>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => trigger('Reset Demo', { reset: true })}
          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-[#0D1526] px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
        >
          <RotateCcw className="h-3 w-3" />
          Reset Match
        </button>
      </div>
    </section>
  );
}
