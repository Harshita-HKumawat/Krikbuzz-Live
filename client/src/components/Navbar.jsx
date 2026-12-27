import { LogIn, LogOut, Radio, ShieldCheck, User, Wifi, WifiOff } from 'lucide-react';

export default function Navbar({ user, wsStatus, onOpenAuth, onLogout }) {
  const isConnected = wsStatus === 'connected';

  return (
    <header className="sticky top-0 z-40 border-b border-[#1E2D4A] bg-[#060B14]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-[#04120B] shadow-lg shadow-emerald-500/20">
            <Radio className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">
                Krikbuzz <span className="text-emerald-400">Live</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-live" />
                Live
              </span>
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              Real-Time Cricket Match Centre with AI
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:flex ${
              isConnected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
            aria-live="polite"
            title={`WebSocket status: ${wsStatus}`}
          >
            {isConnected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span className="capitalize">{wsStatus}</span>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-[#1E2D4A] bg-[#0D1526] px-3 py-1.5">
                {user.role === 'admin' ? (
                  <ShieldCheck className="h-4 w-4 text-amber-400" />
                ) : (
                  <User className="h-4 w-4 text-emerald-400" />
                )}
                <span className="max-w-[110px] truncate text-xs font-semibold text-slate-100 sm:max-w-[160px]">
                  {user.name}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    user.role === 'admin'
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2D4A] bg-[#0D1526] px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
                aria-label="Log out"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#04120B] shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400 focus:ring-offset-2 focus:ring-offset-[#060B14]"
            >
              <LogIn className="h-3.5 w-3.5" />
              Login / Sign Up
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
