// Preliminary CEFR placement from a balanced five-band diagnostic.
// A higher band is only accepted when every lower band meets the threshold.
export const PLACEMENT_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
export function estimatePlacement(scores, threshold = 0.75) {
  let estimate = null;
  let blocked = false;
  const rows = PLACEMENT_LEVELS.map(level => {
    const item = scores[level] || { total: 0, correct: 0 };
    const accuracy = item.total ? item.correct / item.total : 0;
    const passed = item.total > 0 && accuracy >= threshold;
    if (!blocked && passed) estimate = level;
    else if (!passed) blocked = true;
    return { level, total: item.total, correct: item.correct, accuracy: Math.round(accuracy * 100), passed };
  });
  return { estimate, rows, threshold: Math.round(threshold * 100) };
}
