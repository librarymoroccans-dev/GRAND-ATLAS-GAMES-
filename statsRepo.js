import { getAll } from './database.js';
import { computeStats } from '../core/stats.js';

export async function loadStats() {
  const [words, lessons, readings, listening, exercises, sessions, results, progress, srs] = await Promise.all(
    ['words', 'grammar', 'readings', 'dialogues', 'exercises', 'sessions', 'quizResults', 'progress', 'srs'].map(getAll));
  return computeStats({ words, lessons, readings, listening, exercises, sessions, results, progress, srs });
}
