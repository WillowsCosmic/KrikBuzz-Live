'use client';

function getBallBadgeStyle(ball, darkMode) {
  if (ball.is_wicket) return 'bg-rose-600 text-white font-extrabold';
  if (ball.runs === 6) return 'bg-amber-500 text-slate-950 font-extrabold';
  if (ball.runs === 4) return 'bg-sky-600 text-white font-extrabold';
  if (!ball.is_legal) return 'bg-purple-600 text-white font-bold';
  return darkMode
    ? 'bg-slate-800 text-slate-200 border border-slate-700 font-semibold'
    : 'bg-slate-100 text-slate-700 border border-slate-300 font-semibold';
}

export default function BallFeed({ balls, darkMode }) {
  if (balls.length === 0) {
    return (
      <div
        className={`rounded-2xl border p-10 text-center text-sm ${
          darkMode
            ? 'bg-[#111827] border-slate-800 text-slate-400'
            : 'bg-white border-slate-200 text-slate-500'
        }`}
      >
        Waiting for the bowler to run in...
      </div>
    );
  }

  const overRunsMap = {};
  for (const b of balls) {
    overRunsMap[b.over_num] = (overRunsMap[b.over_num] || 0) + Number(b.runs || 0);
  }

  return (
    <div className="space-y-3">
      {[...balls].reverse().map((b) => {
        const isEndOfOver = b.is_legal && b.ball_in_over === 6;

        return (
          <div key={b.seq} className="space-y-3">
            {isEndOfOver && (
              <div className="bg-[#0B1F3A] text-white rounded-xl px-4 py-2.5 flex items-center justify-between text-xs shadow-xs">
                <span className="font-extrabold uppercase tracking-wider text-sky-400">
                  End of Over {b.over_num}
                </span>
                <span className="font-semibold tabular-nums">
                  {overRunsMap[b.over_num]} runs · {b.bowler}
                </span>
              </div>
            )}

            <article
              className={`rounded-2xl border p-3.5 flex items-start gap-3.5 transition-colors ${
                darkMode
                  ? 'bg-[#111827] border-slate-800'
                  : 'bg-white border-slate-200 shadow-2xs'
              }`}
            >
              <div className="flex flex-col items-center shrink-0 pt-0.5">
                <span className="text-[11px] font-mono font-semibold text-slate-400 mb-1 tabular-nums">
                  {b.over_num - 1}.{b.ball_in_over}
                </span>
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center text-xs tabular-nums ${getBallBadgeStyle(
                    b,
                    darkMode
                  )}`}
                >
                  {b.is_wicket
                    ? 'W'
                    : b.extras_type
                    ? `${b.runs}${b.extras_type}`
                    : b.runs}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-400">
                  {b.bowler} to{' '}
                  <span className={darkMode ? 'text-white' : 'text-slate-900'}>{b.batter}</span>
                </p>
                <p
                  className={`text-sm mt-1 leading-relaxed ${
                    darkMode ? 'text-slate-200' : 'text-slate-700'
                  }`}
                >
                  {b.commentary}
                </p>
              </div>
            </article>
          </div>
        );
      })}
    </div>
  );
}
