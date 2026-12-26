interface TitleBarProps {
  subtitle?: string;
}

export function TitleBar({ subtitle }: TitleBarProps) {
  return (
    <header className="app-drag h-9 shrink-0 bg-surface-900 border-b border-white/[0.06] flex items-center justify-between px-3.5 pr-[146px] z-50">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-5 h-5 rounded-md bg-gradient-to-br from-accent-blue to-accent-emerald flex items-center justify-center shadow-sm shrink-0">
          <span className="material-icons text-[13px] text-white font-bold">grid_view</span>
        </div>
        <span className="text-[13px] font-medium tracking-wide text-slate-200 truncate">
          Multi Watch
        </span>
        {subtitle ? (
          <>
            <span className="text-slate-600 text-xs">/</span>
            <span className="text-xs text-slate-400 truncate">{subtitle}</span>
          </>
        ) : null}
      </div>
    </header>
  );
}
