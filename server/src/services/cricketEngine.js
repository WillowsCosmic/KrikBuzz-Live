export function computeScorecard(balls, innings = 1) {
  const inningsBalls = balls.filter((b) => b.innings === innings);
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const b of inningsBalls) {
    runs += Number(b.runs || 0);
    if (b.is_wicket) wickets += 1;
    if (b.is_legal) legalBalls += 1;
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;
  const oversDisplay = `${completedOvers}.${ballsInCurrentOver}`;
  const runRate = legalBalls > 0 ? Number(((runs / legalBalls) * 6).toFixed(2)) : 0.0;

  // Next predictable over (1-indexed): if 0.0 to 0.5, over 1 is active, so next open over is 2
  const currentOverNumber = completedOvers + 1;

  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: oversDisplay,
    currentOverNumber,
    runRate,
  };
}

export function getBucketForRuns(overRuns) {
  if (overRuns <= 5) return '0-5';
  if (overRuns <= 10) return '6-10';
  return '11+';
}

export function scorePredictionBucket(predicted, actual) {
  if (predicted === actual) return 10;
  const order = ['0-5', '6-10', '11+'];
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actual));
  return diff === 1 ? 3 : 0;
}
