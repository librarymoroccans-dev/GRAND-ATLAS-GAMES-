// Vocabulary data access: words, favorites, notebook, spaced-repetition cards.
import { getAll, get, put, remove } from './database.js';
import { newCard, grade } from '../core/srs.js';
import { LEVELS } from '../core/categories.js';

let cache = null;
export async function loadWords() {
  if (!cache) {
    cache = await getAll('words');
    cache.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.word.localeCompare(b.word));
  }
  return cache;
}

export async function favoriteIds() {
  return new Set((await getAll('bookmarks')).filter(b => b.type === 'word').map(b => b.refId));
}
export async function toggleFavorite(id) {
  const key = 'word:' + id;
  if (await get('bookmarks', key)) { await remove('bookmarks', key); return false; }
  await put('bookmarks', { key, type: 'word', refId: id, ts: Date.now() });
  return true;
}

export async function getCards() { return new Map((await getAll('srs')).map(c => [c.wordId, c])); }
export async function getCard(id) { return get('srs', id); }
export async function gradeWord(id, answer) {
  const next = grade((await get('srs', id)) || newCard(id), answer);
  await put('srs', next);
  return next;
}

export const notebookAll = () => getAll('notebook');
export const saveNote = note => put('notebook', { createdAt: Date.now(), ...note });
export const deleteNote = id => remove('notebook', id);

export const saveQuiz = result => put('quizResults', result);
