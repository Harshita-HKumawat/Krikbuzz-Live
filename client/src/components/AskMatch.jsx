import { useState } from 'react';
import { Bot, Send, Sparkles, ShieldCheck, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';

const SUGGESTIONS = [
  'What is the current score and run rate?',
  'Who is the top scorer so far?',
  'How many extras have been conceded?',
  'What is the weather in Mumbai?',
];

export default function AskMatch({ matchId }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');

  const submitQuestion = async (q) => {
    const trimmed = (q ?? question).trim();
    if (trimmed.length < 2) return;

    setError('');
    setLoading(true);
    setQuestion('');

    try {
      const res = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [res, ...prev].slice(0, 6));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Ask the Match AI assistant"
      className="rounded-2xl border border-[#1E2D4A] bg-[#0D1526] p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <Bot className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-white">Ask the Match</h2>
            <p className="text-[10px] text-slate-400">Grounded strictly in live MongoDB stats</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
          <Sparkles className="h-2.5 w-2.5" />
          AI
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={loading}
            onClick={() => submitQuestion(s)}
            className="rounded-full border border-[#1E2D4A] bg-[#0A1120] px-2.5 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/40 hover:text-emerald-200 disabled:opacity-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuestion();
        }}
        className="mt-3 flex items-center gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about score, run rate, top batter, extras..."
          aria-label="Ask a question about the match"
          className="flex-1 rounded-xl border border-[#1E2D4A] bg-[#060B14] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          aria-label="Ask question"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-[#04120B] transition hover:bg-emerald-400 disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      {error && (
        <p className="mt-2 text-xs text-rose-300" role="alert">
          {error}
        </p>
      )}

      <div className="mt-3 space-y-2.5">
        {loading && (
          <div className="animate-pulse rounded-xl border border-[#1E2D4A] bg-[#0A1120] p-3 text-xs text-slate-400">
            Querying match database and generating verified answer...
          </div>
        )}
        {history.map((item, idx) => (
          <div
            key={`${idx}-${item.question}`}
            className={`rounded-xl border p-3 text-xs ${
              item.refused
                ? 'border-amber-500/30 bg-amber-500/10'
                : 'border-emerald-500/25 bg-[#0A1120]'
            }`}
          >
            <p className="font-semibold text-slate-200">Q: {item.question}</p>
            <p className={`mt-1.5 leading-relaxed ${item.refused ? 'text-amber-200' : 'text-emerald-100'}`}>
              {item.answer}
            </p>
            <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-400">
              {item.refused ? (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <AlertTriangle className="h-3 w-3" /> Refused (not in DB)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-400">
                  <ShieldCheck className="h-3 w-3" /> Verified DB answer
                </span>
              )}
              <span>· Source: {item.source}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
