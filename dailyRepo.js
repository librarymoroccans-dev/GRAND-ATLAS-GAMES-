// The daily challenge: one record per calendar day in the 'progress' store.
// Picks (which words / lesson / text / dialogue) are stored so reopening the app shows the same tasks.
import { get, put, getAll } from './database.js';
import { dateKey } from './activity.js';
import { LEVELS } from '../core/categories.js';
import { shuffle } from '../ui/text.js';

export const STEPS = ['words', 'review', 'grammar', 'reading', 'listening', 'final'];
export const WORDS_PER_STEP = 5;
const keyOf = d => 'daily:' + d;

export const getToday = () => get('progress', keyOf(dateKey()));

export async function ensureToday() {
  const k = keyOf(dateKey());
  let rec = await get('progress', k);
  if (!rec) {
    rec = { key: k, type: 'daily', refId: dateKey(), date: dateKey(), picks: {}, steps: Object.fromEntries(STEPS.map(s => [s, false])), completed: false, startedAt: Date.now() };
    await put('progress', rec);
  }
  return rec;
}

export async function setPick(name, value) {
  const rec = await ensureToday();
  rec.picks[name] = value;
  await put('progress', rec);
  return rec;
}

// Marks a step done. The day is complete when every step is done.
export async function markStep(step) {
  const rec = await ensureToday();
  rec.steps[step] = true;
  if (!rec.completed && STEPS.every(s => rec.steps[s])) { rec.completed = true; rec.completedAt = Date.now(); }
  await put('progress', rec);
  return rec;
}

export async function todayStatus() {
  const rec = await getToday();
  const done = rec ? STEPS.filter(s => rec.steps[s]).length : 0;
  return { done, total: STEPS.length, completed: !!rec?.completed };
}

export async function completedDays() {
  return (await getAll('progress')).filter(p => p.type === 'daily' && p.completed).map(p => p.date);
}

// ---- choosing today's material ----
const levelGap = (level, user) => Math.abs(LEVELS.indexOf(level) - LEVELS.indexOf(user));
const nearest = (items, user) => shuffle(items).sort((a, b) => levelGap(a.level, user) - levelGap(b.level, user));

export function pickNewWords(words, cards, user) {
  return nearest(words.filter(w => !cards.has(w.id)), user).slice(0, WORDS_PER_STEP).map(w => w.id);
}

export function pickReview(words, cards) {
  const studied = words.filter(w => cards.has(w.id)).sort((a, b) => cards.get(a.id).due - cards.get(b.id).due);
  return studied.slice(0, WORDS_PER_STEP).map(w => w.id);   // due words first, then the soonest-due others
}

// Prefer something not completed yet, near the person's level.
export function pickUnfinished(items, doneIds, user) {
  const todo = items.filter(x => !doneIds.has(x.id));
  return (nearest(todo.length ? todo : items, user)[0] || null)?.id || null;
}
