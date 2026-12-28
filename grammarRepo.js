import { getAll } from './database.js';
import { LEVELS } from '../core/categories.js';
import * as progress from './progressRepo.js';

export const PASS_PERCENT = progress.PASS_PERCENT;
let cache = null;

export async function loadLessons() {
  if (!cache) {
    cache = await getAll('grammar');
    cache.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.order - b.order);
  }
  return cache;
}
export const getProgressMap = () => progress.getProgressMap('grammar');
export const saveAttempt = (id, correct, total) => progress.saveAttempt('grammar', id, correct, total);
