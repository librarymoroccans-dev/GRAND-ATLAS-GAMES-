// Study activity: recording sessions and computing the dashboard summary.
import { getAll, put } from './database.js';
import { settings } from '../state.js';

export function dateKey(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function logSession(activity, minutes) {
  return put('sessions', { date: dateKey(), ts: Date.now(), activity, minutes });
}

export async function getSummary() {
  const [srs, progress, sessions] = await Promise.all([getAll('srs'), getAll('progress'), getAll('sessions')]);
  const byDay = {};
  for (const s of sessions) byDay[s.date] = (byDay[s.date] || 0) + s.minutes;

  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    week.push(Math.round(byDay[dateKey(d)] || 0));
  }

  // A day counts when the daily goal's minutes were reached or the daily challenge was completed.
  const doneDays = new Set(progress.filter(p => p.type === 'daily' && p.completed).map(p => p.date));
  for (const [day, minutes] of Object.entries(byDay)) if (minutes >= settings.goal) doneDays.add(day);

  // Streak: consecutive counted days ending today (or yesterday, if today is not counted yet).
  const d = new Date();
  if (!doneDays.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (doneDays.has(dateKey(d))) { streak++; d.setDate(d.getDate() - 1); }

  const now = Date.now();
  return {
    wordsLearned: srs.filter(r => r.status === 'familiar' || r.status === 'mastered').length,
    lessonsDone: progress.filter(p => p.type === 'grammar' && p.completed).length,
    streak,
    completedDays: doneDays.size,
    todayMinutes: Math.round(byDay[dateKey()] || 0),
    dueWords: srs.filter(r => r.due <= now).length,
    week
  };
}
