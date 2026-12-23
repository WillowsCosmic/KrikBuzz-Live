
'use client';

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export default function ScoreboardHeader({
  matchInfo,
  stats,
  wsStatus,
  lastSeq,
  loading,
  darkMode,
  onToggleDark,
  user,
  onOpenAuth,
  onLogout,
}) {
  const recentOvers = stats?.oversGrouped?.slice(-2) ?? [];
  const teamA = matchInfo?.team_a || 'IND';
  const teamB = matchInfo?.team_b || 'AUS';
  const live = wsStatus === 'connected';

  function squareBallStyle(ball) {
    if (ball.is_wicket)
      return 'bg-rose-600 text-white border-rose-600';
    if (ball.runs === 4)
      return 'bg-emerald-600 text-white border-emerald-600';
    if (ball.runs === 6)
      return 'bg-indigo-600 text-white border-indigo-600';
    if (!ball.is_legal)
      return 'bg-blue-600 text-white border-blue-600';

    return darkMode
      ? 'bg-slate-800 text-slate-200 border-slate-700'
      : 'bg-white text-slate-800 border-slate-300';
  }

  const theme = darkMode
    ? 'bg-[#0B1120] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';

  const cardTheme = darkMode
    ? 'bg-slate-900/80 border-slate-800'
    : 'bg-slate-50 border-slate-200';

  return (
    <div className={`w-full min-w-0 overflow-hidden border-b transition-colors ${theme}`}>

      {/* ================= MOBILE HEADER ================= */}

      <div className="sm:hidden">

        {/* Brand strip */}

        <header className="bg-gradient-to-r from-[#0B1F3A] via-[#102A4C] to-[#0B1F3A] px-3.5 py-2.5 flex items-center justify-between text-white">

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 shrink-0 rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 font-black text-xs flex items-center justify-center">
              KB
            </div>

            <div className="min-w-0 leading-tight">
              <div className="text-sm font-black tracking-tight">
                Krikbuzz <span className="text-sky-400">Live</span>
              </div>

              <div className="text-[10px] text-slate-300 truncate">
                {matchInfo?.title || `${teamA} vs ${teamB} · T20 Match Centre`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-xs"
            >
              {darkMode ? '☀️' : '🌙'}
            </button>

            {user ? (
              <button
                type="button"
                onClick={onLogout}
                className="px-3 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-bold"
              >
                Logout
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3.5 py-1.5 rounded-full bg-sky-500 text-slate-950 text-[11px] font-extrabold"
              >
                Sign In
              </button>
            )}

          </div>
        </header>

        {loading ? (
          <div className={`m-3 h-40 rounded-2xl animate-pulse ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`} />
        ) : (

          <section aria-label="Live scoreboard" className="px-3.5 py-3 space-y-3">

            {/* Live status */}

            <div className="flex items-center justify-between gap-2">

              <div className="flex items-center gap-2">

                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase border ${
                  live
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-500 border-amber-500/30'
                }`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                  {live ? 'Live' : 'Syncing'}
                </span>

                <span className="text-[11px] font-bold text-blue-500">
                  Over {stats.nextPredictableOver ?? 1}
                </span>

              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-semibold">
                <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black text-[9px] flex items-center justify-center">
                  {teamB}
                </span>

                <span>Yet to bat</span>
                <span className="font-mono text-[10px]">· #{lastSeq}</span>
              </div>

            </div>

            {/* Main score */}

            <div className="flex items-center justify-between gap-2">

              <div className="flex items-center gap-3 min-w-0">

                <div className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white font-black text-sm flex items-center justify-center">
                  {teamA}
                </div>

                <div className="min-w-0">

                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-4xl font-black tracking-tight leading-none tabular-nums">
                      {stats.runs}/{stats.wickets}
                    </span>

                    <span className="text-sm font-bold text-slate-400">
                      ({stats.overs} ov)
                    </span>
                  </div>

                  <div className="text-[11px] font-bold text-blue-500 mt-1">
                    {teamA} · 1st Innings
                  </div>

                </div>
              </div>

              {/* CRR */}

              <div className={`px-3 py-2 rounded-xl border text-right shrink-0 ${cardTheme}`}>

                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  CRR
                </div>

                <div className="text-base font-black text-blue-500 leading-tight">
                  {stats.runRate}
                </div>

                <div className="text-[10px] text-slate-400 mt-0.5">
                  Ext: {stats.extras}
                </div>

              </div>
            </div>

            {/* Batting and bowling cards */}

            <div className="grid grid-cols-2 gap-2.5">

              {/* Batting */}

              <div className={`p-2.5 rounded-xl border min-w-0 ${cardTheme}`}>

                <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  <span>Batting</span>
                  <span className="text-rose-500 whitespace-nowrap">● Strike</span>
                </div>

                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-extrabold truncate">
                    {stats.strikerStats?.name || '—'}*
                  </span>

                  <span className="text-xs font-black text-blue-500 tabular-nums shrink-0">
                    {stats.strikerStats?.runs ?? 0}
                    <span className="text-[10px] font-normal text-slate-400">
                      ({stats.strikerStats?.balls ?? 0})
                    </span>
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-1 text-[10px] text-slate-400 mt-1">
                  <span className="truncate">
                    {stats.nonStrikerStats?.name || '—'}
                  </span>

                  <span className="tabular-nums shrink-0">
                    {stats.nonStrikerStats?.runs ?? 0}({stats.nonStrikerStats?.balls ?? 0})
                  </span>
                </div>

              </div>

              {/* Bowling */}

              <div className={`p-2.5 rounded-xl border min-w-0 ${cardTheme}`}>

                <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  <span>Bowling</span>
                  <span className="text-emerald-500 whitespace-nowrap">● Spell</span>
                </div>

                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-xs font-extrabold truncate">
                    {stats.currentBowlerStats?.name || '—'}
                  </span>

                  <span className="text-xs font-black tabular-nums shrink-0">
                    {stats.currentBowlerStats?.wickets ?? 0}/{stats.currentBowlerStats?.runs ?? 0}
                  </span>
                </div>

                <div className="text-[10px] text-slate-400 mt-1">
                  Overs: {stats.currentBowlerStats?.overs ?? '0.0'}
                </div>

                {stats.prevBowlerStats ? (
                  <div className="text-[10px] text-slate-400 mt-1 truncate">
                    {stats.prevBowlerStats.name} · {stats.prevBowlerStats.wickets}/{stats.prevBowlerStats.runs}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-400 mt-1">
                    Opening spell
                  </div>
                )}

              </div>

            </div>

            {/* Recent overs */}

            {recentOvers.length > 0 && (
              <div className={`pt-2.5 border-t flex items-center gap-2 overflow-x-auto overscroll-x-contain no-scrollbar ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>

                <span className="shrink-0 px-2 py-1 rounded-md bg-blue-600/15 text-blue-500 text-[10px] font-extrabold uppercase">
                  Overs
                </span>

                {recentOvers.map((over, index) => (
                  <div key={over.overNum ?? index} className="flex items-center gap-1.5 shrink-0">

                    {index > 0 && (
                      <span className="text-slate-500">|</span>
                    )}

                    <span className="text-[10px] text-slate-400 font-bold">
                      {ordinal(over.overNum)}
                    </span>

                    {(over.balls || []).map((ball, ballIndex) => (
                      <span
                        key={ball.seq ?? `${over.overNum}-${ballIndex}`}
                        className={`min-w-7 h-7 px-1 rounded-lg border text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${squareBallStyle(ball)}`}
                      >
                        {ball.is_wicket
                          ? 'W'
                          : ball.extras_type
                            ? `${ball.runs}${ball.extras_type}`
                            : ball.runs}
                      </span>
                    ))}

                    <span className="text-[10px] font-bold text-slate-400">
                      {over.total}
                    </span>

                  </div>
                ))}

              </div>
            )}

          </section>
        )}

      </div>

      {/* ================= DESKTOP HEADER ================= */}

      <div className="hidden sm:block">

        <header className="max-w-7xl mx-auto px-4 sm:px-6 pt-3.5 pb-2.5 flex items-center justify-between">

          <div className="flex items-center gap-2.5 min-w-0">

            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center">
              KB
            </div>

            <div className="flex items-center gap-2 text-sm font-semibold min-w-0">
              <span className="font-extrabold text-blue-600">Krikbuzz Live</span>
              <span className="text-slate-400">›</span>
              <span className="text-slate-400 truncate">T20 Match Centre</span>
            </div>

          </div>

          <div className="flex items-center gap-2.5 shrink-0">

            <button
              type="button"
              onClick={onToggleDark}
              aria-label="Toggle theme"
              className={`w-9 h-9 rounded-full border flex items-center justify-center text-sm ${
                darkMode
                  ? 'border-slate-700 bg-slate-800'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              {darkMode ? '☀️' : '🌙'}
            </button>

            {user ? (
              <div className="flex items-center gap-2.5">
                <span className="text-sm font-semibold">
                  {user.name}
                  <span className="text-blue-500 uppercase text-[11px] ml-1">
                    ({user.role})
                  </span>
                </span>

                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3.5 py-1.5 rounded-full border border-rose-500/30 text-rose-500 text-xs font-bold"
                >
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-4 py-1.5 rounded-full bg-blue-600 text-white text-sm font-bold"
              >
                Sign In
              </button>
            )}

          </div>
        </header>

        {/* Desktop scoreboard */}

        <section aria-label="Live scoreboard" className="max-w-7xl mx-auto px-4 sm:px-6 pb-4">

          {loading ? (
            <div className={`h-36 rounded-2xl animate-pulse ${darkMode ? 'bg-slate-800' : 'bg-slate-100'}`} />
          ) : (

            <div className="space-y-3.5">

              <div className="flex items-center justify-between gap-3 pt-1">

                <div className="flex items-center gap-3.5 min-w-0">

                  <div className="w-12 h-12 rounded-full bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                    {teamA}
                  </div>

                  <div>
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-4xl sm:text-5xl font-black tracking-tight tabular-nums">
                        {stats.runs}/{stats.wickets}
                      </span>

                      <span className="text-base font-bold text-slate-400">
                        ({stats.overs} ov)
                      </span>
                    </div>

                    <div className="text-xs font-bold text-blue-500 mt-1">
                      {teamA} · 1st Innings
                    </div>
                  </div>

                </div>

                <div className="text-center shrink-0">

                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30">

                    <span className={`text-xs font-extrabold uppercase ${live ? 'text-emerald-500' : 'text-amber-500'}`}>
                      {live ? '● Live' : '↻ Syncing'}
                    </span>

                    <span className="text-slate-400">·</span>

                    <span className="text-xs font-extrabold text-blue-500">
                      Over {stats.nextPredictableOver ?? 1}
                    </span>

                  </div>

                  <div className="text-[11px] font-mono text-slate-400 mt-1">
                    SEQ #{lastSeq}
                  </div>

                </div>

                <div className="flex items-center gap-3.5 text-right min-w-0">

                  <div>
                    <div className="text-base font-bold text-slate-400">
                      Yet to bat
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {teamB}
                    </div>
                  </div>

                  <div className="w-12 h-12 rounded-full bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center shrink-0">
                    {teamB}
                  </div>

                </div>

              </div>

              <div className="text-center text-sm font-medium">
                {teamA} batting first · CRR:{' '}
                <strong className="text-blue-500">{stats.runRate}</strong>
                {' '}· Extras: <strong>{stats.extras}</strong>
              </div>

              {/* Desktop batting/bowling */}

              <div className={`grid grid-cols-2 gap-4 pt-3 border-t text-sm ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>

                <div>

                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1.5">
                    {teamB} Bowling
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {stats.currentBowlerStats?.name || '—'}
                    </span>

                    <span className="font-bold tabular-nums">
                      {stats.currentBowlerStats?.wickets ?? 0}/{stats.currentBowlerStats?.runs ?? 0}
                      {' '}({stats.currentBowlerStats?.overs ?? '0.0'})
                    </span>
                  </div>

                  {stats.prevBowlerStats && (
                    <div className="flex items-center justify-between text-slate-400 mt-1">
                      <span>{stats.prevBowlerStats.name}</span>
                      <span>
                        {stats.prevBowlerStats.wickets}/{stats.prevBowlerStats.runs}
                        {' '}({stats.prevBowlerStats.overs})
                      </span>
                    </div>
                  )}

                </div>

                <div className="border-l border-slate-500/15 pl-5">

                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-bold mb-1.5">
                    {teamA} Batting
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {stats.strikerStats?.name || '—'}
                    </span>

                    <span className="font-extrabold tabular-nums">
                      {stats.strikerStats?.runs ?? 0}*
                      {' '}({stats.strikerStats?.balls ?? 0})
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-slate-400 mt-1">
                    <span>{stats.nonStrikerStats?.name || '—'}</span>

                    <span className="tabular-nums">
                      {stats.nonStrikerStats?.runs ?? 0}
                      {' '}({stats.nonStrikerStats?.balls ?? 0})
                    </span>
                  </div>

                </div>

              </div>

              {/* Desktop recent overs */}

              {recentOvers.length > 0 && (
                <div className={`pt-3 border-t flex items-center gap-3 overflow-x-auto text-xs ${darkMode ? 'border-slate-800' : 'border-slate-100'}`}>

                  <span className="px-2.5 py-1 rounded-md bg-blue-600/15 text-blue-500 font-extrabold uppercase text-[11px] shrink-0">
                    Recent Overs
                  </span>

                  {recentOvers.map((over, index) => (
                    <div key={over.overNum ?? index} className="flex items-center gap-1.5 shrink-0">

                      {index > 0 && (
                        <span className="text-slate-500 mx-1">|</span>
                      )}

                      <span className="text-slate-400 font-bold">
                        {ordinal(over.overNum)}
                      </span>

                      {(over.balls || []).map((ball, ballIndex) => (
                        <span
                          key={ball.seq ?? `${over.overNum}-${ballIndex}`}
                          className={`min-w-8 h-8 px-1.5 rounded-lg border text-xs font-extrabold flex items-center justify-center whitespace-nowrap tabular-nums ${squareBallStyle(ball)}`}
                        >
                          {ball.is_wicket
                            ? 'W'
                            : ball.extras_type
                              ? `${ball.runs}${ball.extras_type}`
                              : ball.runs}
                        </span>
                      ))}

                      <span className="text-slate-400 font-bold ml-1">
                        {over.total}
                      </span>

                    </div>
                  ))}

                </div>
              )}

            </div>
          )}

        </section>

      </div>
    </div>
  );
}
