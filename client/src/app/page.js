'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { computeFullMatchStats } from '@/lib/cricket';
import ScoreboardHeader from '@/components/ScoreboardHeader';
import AuthModal from '@/components/AuthModal';
import BallFeed from '@/components/BallFeed';
import ScorecardTab from '@/components/ScorecardTab';
import PredictTab from '@/components/PredictTab';
import ChatTab from '@/components/ChatTab';
import AskMatchTab from '@/components/AskMatchTab';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:5000/ws';

function readStoredUser() {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem('kb_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readStoredToken() {
  try {
    return typeof window === 'undefined'
      ? ''
      : window.localStorage.getItem('kb_token') || '';
  } catch {
    return '';
  }
}

export default function KrikbuzzLivePage() {
  const [darkMode, setDarkMode] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [token, setToken] = useState('');
  const [user, setUser] = useState(null);

  const [matchInfo, setMatchInfo] = useState(null);
  const [balls, setBalls] = useState([]);
  const [wsStatus, setWsStatus] = useState('connecting');
  const [loadingMatch, setLoadingMatch] = useState(true);
  const [mobileTab, setMobileTab] = useState('commentary');
  const [desktopPrimaryTab, setDesktopPrimaryTab] = useState('commentary');
  const [desktopSideTab, setDesktopSideTab] = useState('predict');
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [inningsSummary, setInningsSummary] = useState('');


  const lastSeqRef = useRef(0);
  const wsRef = useRef(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(readStoredToken());
    setUser(readStoredUser());
  }, []);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/matches/demo/leaderboard`);
      if (!response.ok) throw new Error(`Leaderboard request failed: ${response.status}`);
      const data = await response.json();
      if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
    } catch (error) {
      console.error('Leaderboard load failed:', error);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadInitial() {
      try {
        const [matchResponse, chatResponse] = await Promise.all([
          fetch(`${API_URL}/api/matches`),
          fetch(`${API_URL}/api/matches/demo/chat`),
        ]);

        if (!matchResponse.ok) throw new Error(`Match request failed: ${matchResponse.status}`);
        const matchData = await matchResponse.json();
        const demoMatch = matchData.matches?.find((match) => match.id === 'demo');

        if (!cancelled && demoMatch) setMatchInfo(demoMatch);

        if (chatResponse.ok) {
          const chatData = await chatResponse.json();
          if (!cancelled && Array.isArray(chatData.messages)) {
            setChatMessages(chatData.messages);
          }
        }

        if (!cancelled) await fetchLeaderboard();
      } catch (error) {
        console.warn('Network unavailable, loading cached offline scorecard:', error.message);
        if (!cancelled) {
          setWsStatus('offline');
          try {
            const cached = window.localStorage.getItem('kb_cached_balls');
            if (cached) {
              const parsed = JSON.parse(cached);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setBalls(parsed);
                lastSeqRef.current = parsed[parsed.length - 1].seq || 0;
              }
            }
          } catch { }
        }
      } finally {
        if (!cancelled) setLoadingMatch(false);
      }
    }


    loadInitial();
    return () => {
      cancelled = true;
    };
  }, [fetchLeaderboard]);

  useEffect(() => {
    let reconnectTimer;
    let isMounted = true;

    function connectWS() {
      if (!isMounted) return;

      setWsStatus(lastSeqRef.current > 0 ? 'reconnecting' : 'connecting');

      let socket;
      try {
        socket = new WebSocket(
          `${WS_URL}?matchId=demo&since=${lastSeqRef.current}`
        );
        wsRef.current = socket;
      } catch (error) {
        console.error('WebSocket connection failed:', error);
        setWsStatus('reconnecting');
        reconnectTimer = setTimeout(connectWS, 2000);
        return;
      }

      socket.onopen = () => {
        if (isMounted) setWsStatus('connected');
      };

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          if (message.type === 'ball') {
            const seq = Number(message.seq);
            if (!Number.isFinite(seq)) return;

            lastSeqRef.current = Math.max(lastSeqRef.current, seq);
            setBalls((previous) => {
              if (previous.some((ball) => ball.seq === seq)) return previous;
              return [...previous, message].sort((a, b) => a.seq - b.seq);
            });
          } else if (message.type === 'commentary') {
            setBalls((previous) =>
              previous.map((ball) =>
                ball.seq === message.seq
                  ? { ...ball, commentary: message.commentary }
                  : ball
              )
            );
          } else if (message.type === 'chat' && message.message) {
            setChatMessages((previous) =>
              previous.some((item) => item.id === message.message.id)
                ? previous
                : [...previous, message.message]
            );
          } else if (message.type === 'reaction') {
            window.dispatchEvent(new CustomEvent('kb-reaction', { detail: message.emoji }));
          } else if (message.type === 'over_settled') {
            fetchLeaderboard();
          } else if (message.type === 'innings_summary' && message.summary) {
            setInningsSummary(message.summary);
          } else if (message.type === 'match_reset') {
            lastSeqRef.current = 0;
            setBalls([]);
            fetchLeaderboard();
          }

        } catch (error) {
          console.error('Invalid WebSocket message:', error);
        }
      };

      socket.onclose = () => {
        if (!isMounted) return;
        setWsStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'reconnecting');
        reconnectTimer = setTimeout(connectWS, 2000);
      };

      socket.onerror = () => socket.close();
    }

    connectWS();

    return () => {
      isMounted = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [fetchLeaderboard]);
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => { });
    }
  }, []);


  const stats = computeFullMatchStats(balls, 1);
  const targetOver =
    stats?.legalBalls === 0 ? 1 : (stats?.nextPredictableOver ?? 0) + 1;
  const latestSeq = balls.length ? balls[balls.length - 1].seq : 0;
  const activeToken = token;

  const mobilePills = [
    { id: 'commentary', label: 'Commentary' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'predict', label: 'Predict' },
    { id: 'chat', label: `Chat (${chatMessages.length})` },
    { id: 'ask', label: 'Ask AI' },
  ];

  const requireAuth = () => setAuthModalOpen(true);

  const renderMobilePanel = () => {
    switch (mobileTab) {
      case 'scorecard':
        return (
          <ScorecardTab
            stats={stats}
            teamA={matchInfo?.team_a || 'IND'}
            teamB={matchInfo?.team_b || 'AUS'}
            darkMode={darkMode}
          />
        );
      case 'predict':
        return (
          <PredictTab
            apiUrl={API_URL}
            token={activeToken}
            targetOver={targetOver}
            leaderboard={leaderboard}
            onPredicted={fetchLeaderboard}
            darkMode={darkMode}
            onRequireAuth={requireAuth}
          />
        );
      case 'chat':
        return (
          <ChatTab
            apiUrl={API_URL}
            token={activeToken}
            messages={chatMessages}
            darkMode={darkMode}
            onRequireAuth={requireAuth}
          />
        );
      case 'ask':
        return (
          <AskMatchTab
            apiUrl={API_URL}
            token={activeToken}
            darkMode={darkMode}
            onRequireAuth={requireAuth}
          />
        );
      case 'commentary':
      default:
        return <BallFeed balls={balls} darkMode={darkMode} />;
    }
  };
  useEffect(() => {
    if (balls.length > 0) {
      try {
        window.localStorage.setItem('kb_cached_balls', JSON.stringify(balls));
      } catch { }
    }
  }, [balls]);


  return (
    <div
      className={`min-h-screen transition-colors ${darkMode ? 'bg-[#14093a] text-slate-100' : 'bg-[#f5f3ff] text-slate-900'
        } overflow-x-clip w-full`}
    >
      <ScoreboardHeader
        matchInfo={matchInfo}
        stats={stats}
        wsStatus={wsStatus}
        lastSeq={latestSeq}
        loading={loadingMatch && balls.length === 0}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((current) => !current)}
        user={user}
        onOpenAuth={requireAuth}
        onLogout={() => {
          setToken('');
          setUser(null);
          try {
            window.localStorage.removeItem('kb_token');
            window.localStorage.removeItem('kb_user');
          } catch (error) {
            console.error('Could not clear stored session:', error);
          }
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        apiUrl={API_URL}
        darkMode={darkMode}
        onAuthSuccess={(newToken, newUser) => {
          setToken(newToken);
          setUser(newUser);
          try {
            window.localStorage.setItem('kb_token', newToken);
            window.localStorage.setItem('kb_user', JSON.stringify(newUser));
          } catch (error) {
            console.error('Could not persist session:', error);
          }
          setAuthModalOpen(false);
        }}
      />

      {/* G2: Dismissible AI Innings Summary Banner */}
      {inningsSummary && (
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4">
          <div
            role="region"
            aria-label="Innings AI Highlights"
            className={`rounded-2xl border p-4 shadow-xs transition-colors ${darkMode
              ? 'bg-linear-to-r from-[#22145a] to-[#3b1f8f] border-blue-500/40 text-slate-100'
              : 'bg-linear-to-r from-blue-50 to-sky-50 border-blue-200 text-slate-900'
              }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    AI Innings Summary
                  </span>
                  <span className="text-xs font-bold text-blue-500">
                    Previous Innings Highlights
                  </span>
                </div>
                <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-line">
                  {inningsSummary}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInningsSummary('')}
                aria-label="Dismiss innings summary"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-500/15 shrink-0 text-xs font-bold"
              >
                ✕
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Mobile navigation */}
      <div
        className={`lg:hidden sticky top-0 z-20 w-full min-w-0 overflow-hidden border-b px-3 py-2 ${darkMode
          ? 'bg-[#14093a]/95 border-slate-800'
          : 'bg-white/95 border-slate-200'
          }`}
      >
        <nav aria-label="Mobile match sections" className="flex w-full min-w-0 items-center justify-start gap-2 overflow-x-auto overscroll-x-contain no-scrollbar scroll-smooth">
          {mobilePills.map((pill) => {
            const active = mobileTab === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setMobileTab(pill.id)}
                aria-pressed={active}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap transition ${active
                  ? darkMode
                    ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                    : 'bg-blue-50 border-blue-600 text-blue-700'
                  : darkMode
                    ? 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
              >
                {pill.label}
              </button>
            );
          })}
        </nav>
      </div>

      <main className="w-full min-w-0 max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 overflow-x-clip">
        {/* Desktop broadcast layout */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:gap-7 items-start">
          <section className="lg:col-span-7 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {[
                  { id: 'commentary', label: 'Live Commentary' },
                  { id: 'scorecard', label: 'Full Scorecard' },
                ].map((tab) => {
                  const active = desktopPrimaryTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDesktopPrimaryTab(tab.id)}
                      aria-pressed={active}
                      className={`px-4 py-2 rounded-full text-xs font-extrabold border transition ${active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : darkMode
                          ? 'bg-[#22145a] border-slate-800 text-slate-300 hover:border-slate-600'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-medium text-slate-400 whitespace-nowrap">
                {balls.length} deliveries bowled
              </span>
            </div>

            {desktopPrimaryTab === 'commentary' ? (
              <BallFeed balls={balls} darkMode={darkMode} />
            ) : (
              <ScorecardTab
                stats={stats}
                teamA={matchInfo?.team_a || 'IND'}
                teamB={matchInfo?.team_b || 'AUS'}
                darkMode={darkMode}
              />
            )}
          </section>

          <aside className="lg:col-span-5 space-y-4 min-w-0">
            <AskMatchTab
              apiUrl={API_URL}
              token={activeToken}
              darkMode={darkMode}
              onRequireAuth={requireAuth}
            />

            <div className={`grid grid-cols-2 p-1.5 rounded-2xl border text-xs font-extrabold ${darkMode
              ? 'bg-[#22145a] border-slate-800'
              : 'bg-white border-slate-200 shadow-xs'
              }`}>
              <button
                type="button"
                onClick={() => setDesktopSideTab('predict')}
                aria-pressed={desktopSideTab === 'predict'}
                className={`py-2.5 rounded-xl transition ${desktopSideTab === 'predict'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-600'
                  }`}
              >
                Predictions &amp; Ranks
              </button>
              <button
                type="button"
                onClick={() => setDesktopSideTab('chat')}
                aria-pressed={desktopSideTab === 'chat'}
                className={`py-2.5 rounded-xl transition ${desktopSideTab === 'chat'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-600'
                  }`}
              >
                Fan Chat ({chatMessages.length})
              </button>
            </div>

            {desktopSideTab === 'predict' ? (
              <PredictTab
                apiUrl={API_URL}
                token={activeToken}
                targetOver={targetOver}
                leaderboard={leaderboard}
                onPredicted={fetchLeaderboard}
                darkMode={darkMode}
                onRequireAuth={requireAuth}
              />
            ) : (
              <ChatTab
                apiUrl={API_URL}
                token={activeToken}
                messages={chatMessages}
                darkMode={darkMode}
                onRequireAuth={requireAuth}
              />
            )}
          </aside>
        </div>

        {/* Mobile single-column content */}
        <div className="lg:hidden">
          {renderMobilePanel()}
        </div>
      </main>
    </div>
  );
}
