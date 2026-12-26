import type { AppMode } from '../types';

interface ModeSelectionScreenProps {
  onSelectMode: (mode: AppMode) => void;
}

export function ModeSelectionScreen({ onSelectMode }: ModeSelectionScreenProps) {
  return (
    <main className="flex-1 min-h-0 overflow-auto bg-surface-950 bg-subtle-grid relative flex items-center justify-center p-8">
      {/* Subtle ambient background glows */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-24 left-1/5 w-[440px] h-[440px] rounded-full bg-accent-blue/[0.07] blur-[110px]" />
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-[420px] h-[420px] rounded-full bg-accent-emerald/[0.05] blur-[110px]" />
        <div className="absolute top-1/4 right-1/6 w-[400px] h-[400px] rounded-full bg-violet-500/[0.06] blur-[110px]" />
      </div>

      <div className="relative w-full max-w-5xl flex flex-col items-center">
        {/* Hero branding */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-blue/25 to-accent-emerald/20 border border-white/10 flex items-center justify-center mb-6 shadow-card">
          <span className="material-icons text-[34px] text-white">grid_view</span>
        </div>

        <h1 className="text-4xl font-bold tracking-tight text-white mb-3 text-center">
          Multi Watch
        </h1>
        <p className="text-slate-400 text-base max-w-xl text-center mb-10 leading-relaxed">
          Open and manage multiple independent browser views of a single link in a clean grid.
          Select how you would like your windows to behave.
        </p>

        {/* Three mode selection cards */}
        <div className="grid grid-cols-3 gap-5 w-full">
          {/* View Mode Card */}
          <button
            type="button"
            onClick={() => onSelectMode('view')}
            className="group relative text-left rounded-2xl bg-surface-900/95 border border-white/[0.08] p-7 transition-all duration-200 hover:bg-surface-850 hover:border-accent-blue/50 hover:shadow-glow hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-blue flex flex-col"
          >
            <div className="flex items-start justify-between mb-5">
              <div className="w-13 h-13 p-3 rounded-xl bg-accent-blue/15 border border-accent-blue/25 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                <span className="material-icons text-[28px] text-accent-blue">autorenew</span>
              </div>
              <span className="material-icons text-slate-500 transition-all duration-200 group-hover:text-accent-blue group-hover:translate-x-1">
                arrow_forward
              </span>
            </div>

            <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">View</h2>
            <p className="text-sm text-slate-400 leading-relaxed mb-6 flex-1">
              Auto-refreshes each window on a staggered schedule
            </p>

            <div className="inline-flex self-start items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-blue/10 border border-accent-blue/20 text-xs font-medium text-blue-300">
              <span className="material-icons text-[14px]">schedule</span>
              <span>Staggered 60s – 108s cycles</span>
            </div>
          </button>

          {/* Watch Mode Card */}
          <button
            type="button"
            onClick={() => onSelectMode('watch')}
            className="group relative text-left rounded-2xl bg-surface-900/95 border border-white/[0.08] p-7 transition-all duration-200 hover:bg-surface-850 hover:border-accent-emerald/50 hover:shadow-glow-teal hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-emerald flex flex-col"
          >
            <div className="flex items-start justify-between mb-5">
              <div className="w-13 h-13 p-3 rounded-xl bg-accent-emerald/15 border border-accent-emerald/25 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                <span className="material-icons text-[28px] text-accent-emerald">visibility</span>
              </div>
              <span className="material-icons text-slate-500 transition-all duration-200 group-hover:text-accent-emerald group-hover:translate-x-1">
                arrow_forward
              </span>
            </div>

            <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Watch</h2>
            <p className="text-sm text-slate-400 leading-relaxed mb-6 flex-1">
              Keeps all windows open without auto-refreshing
            </p>

            <div className="inline-flex self-start items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent-emerald/10 border border-accent-emerald/20 text-xs font-medium text-teal-300">
              <span className="material-icons text-[14px]">pause_circle_outline</span>
              <span>No automatic reloads</span>
            </div>
          </button>

          {/* Manual Mode Card */}
          <button
            type="button"
            onClick={() => onSelectMode('manual')}
            className="group relative text-left rounded-2xl bg-surface-900/95 border border-white/[0.08] p-7 transition-all duration-200 hover:bg-surface-850 hover:border-violet-400/50 hover:shadow-[0_0_0_1px_rgba(167,139,250,0.35),0_12px_40px_rgba(139,92,246,0.14)] hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 flex flex-col"
          >
            <div className="flex items-start justify-between mb-5">
              <div className="w-13 h-13 p-3 rounded-xl bg-violet-500/15 border border-violet-400/25 flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
                <span className="material-icons text-[28px] text-violet-400">tune</span>
              </div>
              <span className="material-icons text-slate-500 transition-all duration-200 group-hover:text-violet-400 group-hover:translate-x-1">
                arrow_forward
              </span>
            </div>

            <h2 className="text-2xl font-bold text-white mb-2 tracking-tight">Manual</h2>
            <p className="text-sm text-slate-400 leading-relaxed mb-6 flex-1">
              Set your own custom refresh interval in minutes
            </p>

            <div className="inline-flex self-start items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-400/20 text-xs font-medium text-violet-300">
              <span className="material-icons text-[14px]">timer</span>
              <span>Custom 0.1m – 120m timer</span>
            </div>
          </button>
        </div>

        <p className="mt-8 text-xs text-slate-500 flex items-center gap-1.5">
          <span className="material-icons text-[14px] text-slate-500">security</span>
          <span>
            Windows share a single persistent browser session so cookies and sign-ins carry across all panes.
          </span>
        </p>
      </div>
    </main>
  );
}
