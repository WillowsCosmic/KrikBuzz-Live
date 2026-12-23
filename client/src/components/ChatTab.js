'use client';

import { useState } from 'react';

export default function ChatTab({ apiUrl, token, messages, darkMode, onRequireAuth }) {
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  async function handleSend(e) {
    e.preventDefault();
    if (!input.trim()) return;
    if (!token) return onRequireAuth();
    setError('');

    try {
      const res = await fetch(`${apiUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text: input }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Message blocked');
      setInput('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div
      className={`p-4 rounded-2xl border flex flex-col h-[420px] ${
        darkMode
          ? 'bg-[#111827] border-slate-800 text-white'
          : 'bg-white border-slate-200 text-slate-900 shadow-2xs'
      }`}
    >
      <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-500/15">
        <h2 className="text-sm font-extrabold">Live Fan Chat</h2>
        <span className="text-[11px] text-slate-400">AI Moderated · 5 msgs / 10s</span>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-10">
            No messages yet. Start the match banter!
          </p>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm ${
                darkMode ? 'bg-slate-900/90' : 'bg-slate-50'
              }`}
            >
              <span className="font-bold text-sky-500 mr-1.5">{m.user_name}:</span>
              <span>{m.text}</span>
            </div>
          ))
        )}
      </div>

      {error && <p className="text-xs text-rose-500 mt-2">{error}</p>}

      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <input
          type="text"
          placeholder={token ? 'Say something about the match...' : 'Sign in to join fan chat...'}
          aria-label="Chat message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`flex-1 rounded-xl border px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-white'
              : 'bg-slate-50 border-slate-300 text-slate-900'
          }`}
        />
        <button
          type="submit"
          className="bg-sky-600 hover:bg-sky-500 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition"
        >
          Send
        </button>
      </form>
    </div>
  );
}
