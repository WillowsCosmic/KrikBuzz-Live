'use client';

import { useState, useEffect } from 'react';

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
  const [floating, setFloating] = useState([]);

  useEffect(() => {
    const onReaction = (e) => {
      const item = { id: crypto.randomUUID(), emoji: e.detail, left: Math.random() * 60 };
      setFloating((list) => [...list.slice(-30), item]);
    };
    window.addEventListener('kb-reaction', onReaction);
    return () => window.removeEventListener('kb-reaction', onReaction);
  }, []);

  function react(emoji) {
    if (!token) return onRequireAuth();
    fetch(`${apiUrl}/api/matches/demo/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ emoji }),
    }).catch(() => { });
  }

  return (
    <div
      className={`p-4 rounded-2xl border flex flex-col h-[420px] ${darkMode
        ? 'bg-[#22145a] border-slate-800 text-white'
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
              className={`px-3 py-2 rounded-xl text-xs sm:text-sm ${darkMode ? 'bg-slate-900/90' : 'bg-slate-50'
                }`}
            >
              <span className="font-bold text-sky-500 mr-1.5">{m.user_name}:</span>
              <span>{m.text}</span>
            </div>
          ))
        )}
      </div>

      {error && <p className="text-xs text-rose-500 mt-2">{error}</p>}
      <div className="pointer-events-none absolute right-4 bottom-28 w-24 h-48">
        {floating.map((f) => (
          <span
            key={f.id}
            className="reaction absolute bottom-0 text-2xl"
            style={{ left: `${f.left}%` }}
            onAnimationEnd={() => setFloating((list) => list.filter((x) => x.id !== f.id))}
          >
            {f.emoji}
          </span>
        ))}
      </div>

      <div className="flex gap-2 mt-2">
        {['🔥', '👏', '😮', '❤️', '😢'].map((emoji) => (
          <button key={emoji} type="button" onClick={() => react(emoji)}
            className="px-3 py-1 rounded-full bg-slate-500/15 hover:bg-slate-500/30 active:scale-90 transition">
            {emoji}
          </button>
        ))}
      </div>
      
      <form onSubmit={handleSend} className="mt-3 flex gap-2">
        <input
          type="text"
          placeholder={token ? 'Say something about the match...' : 'Sign in to join fan chat...'}
          aria-label="Chat message"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`flex-1 rounded-xl border px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${darkMode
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
