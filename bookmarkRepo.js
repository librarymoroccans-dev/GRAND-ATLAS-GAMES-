// Bookmarks for any item. Words use the same store (type 'word'), see vocabRepo favorites.
import { get, put, remove, getAll } from './database.js';

export async function isBookmarked(type, id) { return !!(await get('bookmarks', `${type}:${id}`)); }
export async function toggleBookmark(type, id) {
  const key = `${type}:${id}`;
  if (await get('bookmarks', key)) { await remove('bookmarks', key); return false; }
  await put('bookmarks', { key, type, refId: id, ts: Date.now() });
  return true;
}
export const listBookmarks = () => getAll('bookmarks');
