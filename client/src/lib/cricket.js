export function computeFullMatchStats(balls, innings = 1) {
  const inningsBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;

  // Track batting & bowling tables
  const battersMap = new Map();
  const bowlersMap = new Map();

  // Track strike rotation to identify active striker & non-striker
  let striker = 'Rohit Sharma';
  let nonStriker = 'Virat Kohli';
  const roster = [
    'Rohit Sharma',
    'Virat Kohli',
    'Suryakumar Yadav',
    'Hardik Pandya',
    'Rishabh Pant',
    'Rinku Singh',
    'Axar Patel',
  ];
  let nextRosterIdx = 2;

  function ensureBatter(name) {
    if (!battersMap.has(name)) {
      battersMap.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        out: false,
        dismissal: 'not out',
      });
    }
    return battersMap.get(name);
  }

  function ensureBowler(name) {
    if (!bowlersMap.has(name)) {
      bowlersMap.set(name, {
        name,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
      });
    }
    return bowlersMap.get(name);
  }

  // Initialize openers
  ensureBatter(striker);
  ensureBatter(nonStriker);

  for (const b of inningsBalls) {
    const ballRuns = Number(b.runs || 0);
    runs += ballRuns;

    const bat = ensureBatter(b.batter);
    const bowl = ensureBowler(b.bowler);

    // Batter runs & balls (wides don't count as batter balls/runs)
    if (b.extras_type !== 'WD') {
      const batRuns = b.extras_type === 'NB' ? Math.max(0, ballRuns - 1) : ballRuns;
      bat.runs += batRuns;
      if (batRuns === 4) bat.fours += 1;
      if (batRuns === 6) bat.sixes += 1;
      bat.balls += 1;
    } else {
      extras += ballRuns;
    }

    if (b.extras_type === 'NB') extras += 1;

    // Bowler figures
    bowl.runs += ballRuns;
    if (b.is_legal) {
      bowl.legalBalls += 1;
      legalBalls += 1;
    }

    if (b.is_wicket) {
      wickets += 1;
      bowl.wickets += 1;
      bat.out = true;
      bat.dismissal = `c & b ${b.bowler}`;
      striker = roster[nextRosterIdx % roster.length];
      nextRosterIdx += 1;
      ensureBatter(striker);
    } else {
      const effectiveRuns = b.extras_type === 'WD' || b.extras_type === 'NB' ? ballRuns - 1 : ballRuns;
      if (effectiveRuns % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    if (b.is_legal && legalBalls % 6 === 0) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInOver = legalBalls % 6;
  const overs = `${completedOvers}.${ballsInOver}`;
  const runRate = legalBalls > 0 ? ((runs / legalBalls) * 6).toFixed(2) : '0.00';
  const nextPredictableOver = completedOvers + 1;

  // Format batting & bowling lists
  const battingList = Array.from(battersMap.values()).map((bt) => ({
    ...bt,
    sr: bt.balls > 0 ? ((bt.runs / bt.balls) * 100).toFixed(1) : '0.0',
  }));

  const bowlingList = Array.from(bowlersMap.values()).map((bw) => {
    const ov = `${Math.floor(bw.legalBalls / 6)}.${bw.legalBalls % 6}`;
    const econ = bw.legalBalls > 0 ? ((bw.runs / bw.legalBalls) * 6).toFixed(2) : '0.00';
    return { ...bw, overs: ov, econ };
  });

  // Active 2 batters & 2 bowlers for the Google-style match card
  const strikerStats = ensureBatter(striker);
  const nonStrikerStats = ensureBatter(nonStriker);

  const latestBall = inningsBalls[inningsBalls.length - 1] || null;
  const currentBowlerName = latestBall?.bowler || 'Pat Cummins';
  const currentBowlerStats =
    bowlingList.find((bw) => bw.name === currentBowlerName) || {
      name: currentBowlerName,
      overs: '0.0',
      runs: 0,
      wickets: 0,
    };
  const prevBowlerStats =
    [...bowlingList].reverse().find((bw) => bw.name !== currentBowlerName) || null;

  // Group deliveries by over for the square ball strip
  const oversGrouped = [];
  const byOver = new Map();
  for (const b of inningsBalls) {
    if (!byOver.has(b.over_num)) byOver.set(b.over_num, []);
    byOver.get(b.over_num).push(b);
  }
  for (const [overNum, list] of byOver.entries()) {
    const total = list.reduce((s, item) => s + Number(item.runs || 0), 0);
    oversGrouped.push({ overNum, balls: list, total });
  }

  return {
    runs,
    wickets,
    legalBalls,
    extras,
    overs,
    runRate,
    nextPredictableOver,
    strikerStats,
    nonStrikerStats,
    currentBowlerStats,
    prevBowlerStats,
    battingList,
    bowlingList,
    oversGrouped,
  };
}

