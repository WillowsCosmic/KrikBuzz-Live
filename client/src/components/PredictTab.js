'use client';

import { useState } from 'react';

export default function PredictTab({
  apiUrl,
  token,
  targetOver,
  leaderboard,
  onPredicted,
  darkMode,
  onRequireAuth,
}) {
  const [selectedBucket, setSelectedBucket] = useState('6-10');
  const [status, setStatus] = useState({ type: '', msg: '' });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!token) return onRequireAuth();
    setStatus({ type: '', msg: '' });

    try {
      const res = await fetch(`${apiUrl}/api/matches/demo/predictions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ innings: 1, over: targetOver, bucket: selectedBucket }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Prediction rejected');

      setStatus({
        type: 'ok',
        msg: `Locked in "${selectedBucket}" runs for Over ${targetOver}!`,
      });
      onPredicted();
    } catch (err) {
      setStatus({ type: 'err', msg: err.message });
    }
  }

  const cardClass = darkMode
    ? 'bg-[#22145a] border-slate-800 text-white'
    : 'bg-white border-slate-200 text-slate-900 shadow-2xs';

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className={`p-4 rounded-2xl border space-y-3.5 ${cardClass}`}>
        <div>
          <h2 className="text-sm font-extrabold">Predict Runs for Over {targetOver}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            10 pts exact · 3 pts adjacent bucket. Locks as soon as ball 1 is bowled.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {['0-5', '6-10', '11+'].map((bucket) => (
            <button
              key={bucket}
              type="button"
              onClick={() => setSelectedBucket(bucket)}
              className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition ${selectedBucket === bucket
                  ? 'bg-sky-600 border-sky-500 text-white shadow-xs'
                  : darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                }`}
            >
              {bucket} runs
            </button>
          ))}
        </div>

        <button
          type="submit"
          disabled={targetOver > 5}
          className="w-full py-2.5 rounded-xl bg-[#0B1F3A] hover:bg-sky-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition"
        >
          {token ? `Lock In Over ${targetOver} Prediction` : 'Sign In to Predict'}
        </button>

        {status.msg && (
          <p className={`text-xs font-medium ${status.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'}`}>
            {status.msg}
          </p>
        )}
      </form>

      <div className={`p-4 rounded-2xl border ${cardClass}`}>
        <h3 className="text-sm font-extrabold mb-3">Live Fan Leaderboard</h3>
        {leaderboard.length === 0 ? (
          <p className="text-xs text-slate-400">
            No scored predictions yet. Lock in a prediction above!
          </p>
        ) : (
          <ul className={`divide-y text-xs sm:text-sm ${darkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
            {leaderboard.map((row, idx) => (
              <li key={row.user_id} className="py-2.5 flex items-center justify-between">
                <span>
                  <span className="text-slate-400 font-mono mr-2">#{idx + 1}</span>
                  <span className="font-semibold">{row.name}</span>
                </span>
                <span className="font-extrabold text-sky-500 tabular-nums">{row.points} pts</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
