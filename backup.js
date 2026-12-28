// Export, import and reset of user data. Content is never exported (it ships with the app).
import { USER_STORES, getAll, replaceMany } from './database.js';
import { settings, set } from '../state.js';
import { dateKey } from './activity.js';

const APP = 'english-trainer';
const SCHEMA = 1;

export async function buildBackup() {
  const data = {};
  for (const s of USER_STORES) data[s] = await getAll(s);
  return JSON.stringify({ app: APP, schema: SCHEMA, exportedAt: new Date().toISOString(), settings: { ...settings }, data }, null, 1);
}

export async function downloadBackup() {
  const blob = new Blob([await buildBackup()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `english-trainer-backup-${dateKey()}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export async function copyBackup() {
  await navigator.clipboard.writeText(await buildBackup());
}

export async function restoreBackup(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('invalid'); }
  if (!obj || obj.app !== APP || typeof obj.data !== 'object' || obj.data === null) throw new Error('invalid');
  if (obj.schema > SCHEMA) throw new Error('invalid');

  const map = {};
  for (const s of USER_STORES) map[s] = Array.isArray(obj.data[s]) ? obj.data[s] : [];
  await replaceMany(map);

  const st = obj.settings || {};
  const patch = {};
  if (['en', 'ar'].includes(st.lang)) patch.lang = st.lang;
  if (['system', 'light', 'dark'].includes(st.theme)) patch.theme = st.theme;
  if (['A1', 'A2', 'B1', 'B2', 'C1'].includes(st.level)) patch.level = st.level;
  if ([10, 20, 30].includes(st.goal)) patch.goal = st.goal;
  if (typeof st.autoSpeak === 'boolean') patch.autoSpeak = st.autoSpeak;
  if (typeof st.onlineSR === 'boolean') patch.onlineSR = st.onlineSR;
  if (typeof st.onboarded === 'boolean') patch.onboarded = st.onboarded;
  set(patch);
}

export async function resetProgress() {
  const map = {};
  for (const s of USER_STORES) map[s] = [];
  await replaceMany(map);
}
