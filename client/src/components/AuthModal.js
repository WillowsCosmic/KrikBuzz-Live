'use client';

import { useState } from 'react';

export default function AuthModal({ isOpen, onClose, apiUrl, darkMode, onAuthSuccess }) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'signup'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body =
        authMode === 'signup' ? form : { email: form.email, password: form.password };

      const res = await fetch(`${apiUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      setForm({ name: '', email: '', password: '' });
      onAuthSuccess(data.token, data.user);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
    >
      <div
        className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl transition-colors ${
          darkMode
            ? 'bg-[#22145a] border-slate-800 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between pb-4 border-b border-slate-200/20">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-extrabold">
              {authMode === 'login' ? 'Welcome Back to Krikbuzz' : 'Join Krikbuzz Live'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Sign in to predict overs, chat with fans, and ask the match AI.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-500/10"
          >
            ✕
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-xl mt-4 text-xs font-bold ${
            darkMode ? 'bg-slate-900' : 'bg-slate-100'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setAuthMode('login');
              setError('');
            }}
            className={`py-2 rounded-lg transition ${
              authMode === 'login'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setError('');
            }}
            className={`py-2 rounded-lg transition ${
              authMode === 'signup'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {authMode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold mb-1 text-slate-400">
                Full Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Rohan Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                  darkMode
                    ? 'bg-slate-900 border-slate-700 text-white'
                    : 'bg-slate-50 border-slate-300 text-slate-900'
                }`}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-400">
              Email Address
            </label>
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1 text-slate-400">
              Password
            </label>
            <input
              type="password"
              required
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                darkMode
                  ? 'bg-slate-900 border-slate-700 text-white'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
              }`}
            />
          </div>

          {error && (
            <p className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-sm shadow-sm transition"
          >
            {submitting
              ? 'Please wait...'
              : authMode === 'login'
              ? 'Sign In to Match Centre'
              : 'Create Fan Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
