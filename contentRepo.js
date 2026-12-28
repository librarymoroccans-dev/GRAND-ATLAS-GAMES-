// Reading texts and writing exercises.
import { getAll } from './database.js';
import { LEVELS } from '../core/categories.js';

let readings = null, exercises = null, dialogues = null, speaking = null;
const byLevel = (a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id);

export async function loadReadings() {
  if (!readings) readings = (await getAll('readings')).sort(byLevel);
  return readings;
}
export async function loadExercises() {
  if (!exercises) exercises = (await getAll('exercises')).sort(byLevel);
  return exercises;
}

export async function loadListening() {
  if (!dialogues) dialogues = (await getAll('dialogues')).sort(byLevel);
  return dialogues;
}
export async function loadSpeaking() {
  if (!speaking) speaking = (await getAll('speaking')).sort(byLevel);
  return speaking;
}
