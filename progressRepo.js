// Progress for any activity type ('grammar', 'reading', 'writing'), stored in the 'progress' store.
import { getAll, get, put } from './database.js';

export const PASS_PERCENT = 70;

export async function getProgressMap(type) {
  return new Map((await getAll('progress')).filter(p => p.type === type).map(p => [p.refId, p]));
}

// Records a scored attempt. Completed once any attempt reaches PASS_PERCENT.
export async function saveAttempt(type, id, correct, total) {
  const percent = Math.round((correct / total) * 100);
  const key = `${type}:${id}`;
  const old = (await get('progress', key)) || { key, type, refId: id, attempts: 0, best: 0, completed: false };
  const passed = percent >= PASS_PERCENT;
  const next = { ...old, attempts: old.attempts + 1, best: Math.max(old.best, percent), last: percent,
    completed: old.completed || passed, completedAt: old.completed ? old.completedAt : (passed ? Date.now() : undefined) };
  await put('progress', next);
  await put('quizResults', { ts: Date.now(), type, refId: id, lessonId: id, total, correct });
  return next;
}

// Open-ended writing: stores the text on this device. Nothing is graded.
export async function saveWriting(id, { text, completed }) {
  const key = 'writing:' + id;
  const old = (await get('progress', key)) || { key, type: 'writing', refId: id, attempts: 0, best: 0, completed: false };
  const next = { ...old, text, ts: Date.now(), completed: old.completed || !!completed,
    completedAt: old.completed ? old.completedAt : (completed ? Date.now() : undefined) };
  await put('progress', next);
  return next;
}
export const getProgress = (type, id) => get('progress', `${type}:${id}`);
