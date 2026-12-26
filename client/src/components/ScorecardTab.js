'use client';

export default function ScorecardTab({ stats, teamA = 'IND', teamB = 'AUS', darkMode }) {
  const cardClass = darkMode
    ? 'bg-[#22145a] border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-slate-900 shadow-xs';

  const headerRowClass = darkMode
    ? 'bg-slate-900/90 text-slate-400 border-b border-slate-800'
    : 'bg-slate-50 text-slate-500 border-b border-slate-200';

  const dividerClass = darkMode ? 'divide-slate-800/80' : 'divide-slate-100';
  const battingList = stats?.battingList ?? [];
  const bowlingList = stats?.bowlingList ?? [];
  const strikerName = stats?.strikerStats?.name;

  return (
    <div className="space-y-5">
      <section className={`rounded-2xl border overflow-hidden ${cardClass}`}>
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-slate-500/15">
          <h2 className="text-base font-extrabold">{teamA} Batting</h2>
          <span className="text-sm font-extrabold tabular-nums text-blue-500">
            {stats?.runs ?? 0}/{stats?.wickets ?? 0} ({stats?.overs ?? '0.0'} ov)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className={`text-xs uppercase tracking-wider ${headerRowClass}`}>
              <tr>
                <th className="py-2.5 px-5 font-bold">Batter</th>
                <th className="py-2.5 px-3 text-right font-bold">R</th>
                <th className="py-2.5 px-3 text-right font-bold">B</th>
                <th className="py-2.5 px-3 text-right font-bold">4s</th>
                <th className="py-2.5 px-3 text-right font-bold">6s</th>
                <th className="py-2.5 px-5 text-right font-bold">SR</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dividerClass}`}>
              {battingList.length ? battingList.map((batter, index) => {
                const isNotOut = !batter.out;
                const isStriker = batter.name === strikerName && isNotOut;

                return (
                  <tr
                    key={`${batter.name}-${index}`}
                    className={isNotOut
                      ? darkMode ? 'bg-emerald-500/5' : 'bg-emerald-50/50'
                      : 'opacity-75'}
                  >
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-bold ${isNotOut ? '' : 'text-slate-400'}`}>
                          {batter.name}
                          {isStriker && <span className="text-rose-500 ml-0.5">*</span>}
                        </span>
                        {isNotOut && (
                          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500">
                            Not Out
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">{batter.dismissal || (isNotOut ? 'not out' : '')}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-black text-base tabular-nums">{batter.runs ?? 0}</td>
                    <td className="py-3 px-3 text-right text-slate-400 tabular-nums">{batter.balls ?? 0}</td>
                    <td className="py-3 px-3 text-right text-slate-400 tabular-nums">{batter.fours ?? 0}</td>
                    <td className="py-3 px-3 text-right text-slate-400 tabular-nums">{batter.sixes ?? 0}</td>
                    <td className="py-3 px-5 text-right text-slate-400 tabular-nums">{batter.sr ?? '0.0'}</td>
                  </tr>
                );
              }) : (
                <tr><td colSpan={6} className="px-5 py-6 text-center text-slate-400">No batting data yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 text-xs sm:text-sm text-slate-400 border-t border-slate-500/15 flex justify-between">
          <span>Extras</span>
          <strong className="tabular-nums">{stats?.extras ?? 0}</strong>
        </div>
      </section>

      <section className={`rounded-2xl border overflow-hidden ${cardClass}`}>
        <div className="px-5 py-3.5 border-b border-slate-500/15">
          <h2 className="text-base font-extrabold">{teamB} Bowling</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className={`text-xs uppercase tracking-wider ${headerRowClass}`}>
              <tr>
                <th className="py-2.5 px-5 font-bold">Bowler</th>
                <th className="py-2.5 px-3 text-right font-bold">O</th>
                <th className="py-2.5 px-3 text-right font-bold">R</th>
                <th className="py-2.5 px-3 text-right font-bold">W</th>
                <th className="py-2.5 px-5 text-right font-bold">ECON</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${dividerClass}`}>
              {bowlingList.length ? bowlingList.map((bowler, index) => (
                <tr key={`${bowler.name}-${index}`}>
                  <td className="py-3 px-5 font-bold">{bowler.name}</td>
                  <td className="py-3 px-3 text-right text-slate-400 tabular-nums">{bowler.overs ?? '0.0'}</td>
                  <td className="py-3 px-3 text-right text-slate-400 tabular-nums">{bowler.runs ?? 0}</td>
                  <td className="py-3 px-3 text-right font-black text-base tabular-nums text-blue-500">{bowler.wickets ?? 0}</td>
                  <td className="py-3 px-5 text-right text-slate-400 tabular-nums">{bowler.econ ?? '0.00'}</td>
                </tr>
              )) : (
                <tr><td colSpan={5} className="px-5 py-6 text-center text-slate-400">No bowling data yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
