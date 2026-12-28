// Pure statistics. No storage or UI here, so it can be tested on its own.
import { estimateLevel, LEVEL_ORDER } from './levels.js';
import { dateKey } from '../db/activity.js';

const WEAK_CATEGORY_MIN = 5;

export function computeStats(d, now = new Date()) {
  const wordById = new Map(d.words.map(w => [w.id, w]));
  const levelOfRef = new Map();
  for (const list of [d.lessons, d.readings, d.listening, d.exercises]) for (const x of list) levelOfRef.set(x.id, x.level);

  // ---- study time
  const byDay = {}, byActivity = {};
  let totalMinutes = 0;
  for (const s of d.sessions) {
    byDay[s.date] = (byDay[s.date] || 0) + s.minutes;
    byActivity[s.activity] = (byActivity[s.activity] || 0) + s.minutes;
    totalMinutes += s.minutes;
  }
  const lastDays = n => Array.from({ length: n }, (_, i) => {
    const x = new Date(now); x.setDate(x.getDate() - (n - 1 - i));
    return { key: dateKey(x), date: x, minutes: Math.round((byDay[dateKey(x)] || 0) * 10) / 10 };
  });
  const week = lastDays(7), month = lastDays(30);

  // ---- assessment evidence and accuracy
  const evidence = {}, typeAcc = {}, cat = {};
  const add = (map, key, ok, n = 1) => { const e = (map[key] ||= { total: 0, correct: 0 }); e.total += n; if (ok) e.correct += n; };
  let overall = { total: 0, correct: 0 };
  for (const r of d.results) {
    typeAcc[r.type] ||= { total: 0, correct: 0 };
    typeAcc[r.type].total += r.total; typeAcc[r.type].correct += r.correct;
    overall.total += r.total; overall.correct += r.correct;

    const items = Array.isArray(r.items) ? r.items : null;
    if (r.type === 'levelcheck' && items) { for (const it of items) if (it.level) add(evidence, it.level, it.ok); }
    else if (items && (r.type === 'vocab' || r.type === 'daily')) {
      for (const it of items) { const w = wordById.get(it.wordId); if (w) add(evidence, w.level, it.ok); }
    } else if (!items) {
      const lvl = levelOfRef.get(r.refId ?? r.lessonId);
      if (lvl) { evidence[lvl] ||= { total: 0, correct: 0 }; evidence[lvl].total += r.total; evidence[lvl].correct += r.correct; }
    }
    if (items) for (const it of items) { const w = wordById.get(it.wordId); if (w) add(cat, w.category, it.ok); }
  }

  const srs = d.srs;
  const difficultBy = {};
  for (const c of srs) if (c.status === 'difficult') { const w = wordById.get(c.wordId); if (w) difficultBy[w.category] = (difficultBy[w.category] || 0) + 1; }
  const categories = Object.entries(cat).filter(([, e]) => e.total >= WEAK_CATEGORY_MIN)
    .map(([c, e]) => ({ cat: c, total: e.total, correct: e.correct, acc: Math.round((e.correct / e.total) * 100), difficult: difficultBy[c] || 0 }))
    .sort((a, b) => a.acc - b.acc || b.total - a.total);

  // ---- skills progress
  const done = type => d.progress.filter(p => p.type === type && p.completed).length;
  const skills = {
    words: { studied: srs.length, learned: srs.filter(c => c.status === 'familiar' || c.status === 'mastered').length, total: d.words.length },
    grammar: { done: done('grammar'), total: d.lessons.length },
    reading: { done: done('reading'), total: d.readings.length },
    listening: { done: done('listening'), total: d.listening.filter(x => x.kind !== 'expressions').length },
    writing: { done: done('writing'), total: d.exercises.length }
  };

  const recent = [...d.results].sort((a, b) => b.ts - a.ts).slice(0, 10).map(r => ({ ts: r.ts, type: r.type, correct: r.correct, total: r.total }));

  return {
    totalMinutes: Math.round(totalMinutes), weekMinutes: Math.round(week.reduce((a, b) => a + b.minutes, 0)),
    week, month, byActivity: Object.entries(byActivity).map(([a, m]) => ({ activity: a, minutes: Math.round(m) })).filter(x => x.minutes > 0).sort((a, b) => b.minutes - a.minutes),
    overall, typeAcc, skills, categories, recent, level: estimateLevel(evidence), evidence
  };
}
export { LEVEL_ORDER };
