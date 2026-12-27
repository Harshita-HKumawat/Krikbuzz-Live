import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';

export default function FanChat({ matchId, messages, user, token, onOpenAuth }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    setError('');
    setText('');
  }, [user?.id]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) return;

    setError('');
    setSending(true);
    try {
      await api.sendChat(matchId, trimmed, token);
      setText('');
    } catch (err) {
      if (err.status === 422) {
        setError(`Blocked (HTTP 422): ${err.message}`);
      } else if (err.status === 429) {
        setError(`Rate limited (HTTP 429): ${err.message}`);
      } else {
        setError(err.message);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Live fan chat"
      className="flex flex-col rounded-2xl border border-[#1E2D4A] bg-[#0D1526] overflow-hidden"
    >
      <div className="flex items-center justify-between border-b border-[#1E2D4A] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-bold text-white">Fan Chat</h2>
        </div>
        <span className="text-[10px] font-medium text-slate-400">AI Moderated · 5 msgs / 10s</span>
      </div>

      <div className="h-64 space-y-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="text-xs font-medium text-slate-400">No messages yet</p>
            <p className="mt-1 text-[11px] text-slate-500">Cheer on your team in real time!</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user && m.userId === user.id;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span className="font-semibold text-slate-300">{m.userName}</span>
                  {m.userRole === 'admin' && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] font-bold text-amber-300">
                      ADMIN
                    </span>
                  )}
                </div>
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-1.5 text-xs leading-relaxed ${
                    isMine
                      ? 'rounded-tr-sm bg-emerald-500/20 text-emerald-100 border border-emerald-500/30'
                      : 'rounded-tl-sm bg-[#121E35] text-slate-200 border border-[#1E2D4A]'
                  }`}
                >
                  {m.message}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-[#1E2D4A] bg-[#0A1120] p-3">
        {error && (
          <div
            role="alert"
            className="mb-2 flex items-start gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300"
          >
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={user ? 'Say something nice about the match...' : 'Log in to join the chat...'}
            aria-label="Chat message"
            className="flex-1 rounded-xl border border-[#1E2D4A] bg-[#060B14] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-1 focus:ring-emerald-400"
          />
          <button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-[#04120B] transition hover:bg-emerald-400 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </section>
  );
}
