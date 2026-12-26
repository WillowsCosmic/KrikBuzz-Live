'use client';

import { useState } from 'react';
import { CiMicrophoneOn } from "react-icons/ci";
import { FaMicrophone } from "react-icons/fa";

export default function AskMatchTab({ apiUrl, token, darkMode, onRequireAuth }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [asking, setAsking] = useState(false);
  const [isListening, setIsListening] = useState(false);

  async function handleAsk(e, voiceText = null) {
    if (e) e.preventDefault();
    const q = (voiceText ?? question).trim();
    if (!q) return;
    if (!token) return onRequireAuth();

    setAsking(true);
    setAnswer('');
    try {
      const res = await fetch(`${apiUrl}/api/matches/demo/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setAnswer(data.answer || data.error || 'No answer available.');
    } catch {
      setAnswer('Network error while asking the match.');
    } finally {
      setAsking(false);
    }
  }

  function handleVoiceAsk() {
    if (!token) return onRequireAuth();
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setAnswer('Voice recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setQuestion(transcript);
      handleAsk(null, transcript);
    };
    recognition.start();
  }

  return (
    <div
      className={`p-4 rounded-2xl border space-y-3.5 ${
        darkMode
          ? 'bg-[#22145a] border-slate-800 text-white'
          : 'bg-white border-slate-200 text-slate-900 shadow-2xs'
      }`}
    >
      <div>
        <h2 className="text-sm font-extrabold">Ask the Match (Grounded AI)</h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Answers strictly from verified match stats—type or tap 🎙️ to ask by voice.
        </p>
      </div>

      <form onSubmit={handleAsk} className="flex gap-2">
        <input
          type="text"
          placeholder="e.g., Who is the top scorer?"
          aria-label="Ask a question about the match"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className={`flex-1 rounded-xl border px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
            darkMode
              ? 'bg-slate-900 border-slate-700 text-white'
              : 'bg-slate-50 border-slate-300 text-slate-900'
          }`}
        />
        <button
          type="button"
          onClick={handleVoiceAsk}
          aria-label="Ask by voice"
          title="Voice Ask the Match"
          className={`px-3 py-2 rounded-xl text-sm font-bold border transition ${
            isListening
              ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
              : darkMode
              ? 'bg-slate-900 border-slate-700 text-sky-400 hover:bg-slate-800'
              : 'bg-slate-50 border-slate-300 text-sky-600 hover:bg-slate-100'
          }`}
        >
          {isListening ? <FaMicrophone /> : <CiMicrophoneOn />}
        </button>
        <button
          type="submit"
          disabled={asking}
          className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition"
        >
          {asking ? '...' : 'Ask'}
        </button>
      </form>

      {answer && (
        <div
          aria-live="polite"
          className={`p-3.5 rounded-xl border text-xs sm:text-sm leading-relaxed ${
            darkMode
              ? 'bg-slate-900/90 border-slate-700 text-slate-100'
              : 'bg-sky-50/70 border-sky-200 text-slate-800'
          }`}
        >
          {answer}
        </div>
      )}
    </div>
  );
}
