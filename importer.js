// Loads educational JSON from /content into IndexedDB.
// Runs only when content/manifest.json has a new contentVersion. User data is never touched.
import { get, put, replaceMany, CONTENT_STORES } from './database.js';
import { isUnlocked, unlockedPacks } from '../core/entitlements.js';

async function fetchJSON(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const nonEmpty = v => typeof v === 'string' && v.trim().length > 0;
function validQuestion(q) {
  if (!q || !nonEmpty(q.why)) return false;
  if (q.type === 'mcq') return nonEmpty(q.q) && Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length;
  if (q.type === 'order') return Array.isArray(q.words) && q.words.length >= 3;
  return false;
}
function validGrammar(path, l) {
  const bad = what => { throw new Error(`${path}: lesson "${l.id}" has ${what}`); };
  for (const f of ['title', 'titleAr', 'explainAr', 'explainEn', 'level']) if (!nonEmpty(l[f])) bad('missing ' + f);
  if (!Array.isArray(l.formula) || !l.formula.length) bad('no formula');
  for (const k of ['positive', 'negative', 'question']) if (!Array.isArray(l.examples?.[k]) || !l.examples[k].length) bad('no ' + k + ' examples');
  if (!Array.isArray(l.mistakes) || !l.mistakes.length) bad('no common mistakes');
  for (const k of ['exercises', 'quiz']) {
    if (!Array.isArray(l[k]) || l[k].length < 3) bad('fewer than 3 ' + k);
    if (!l[k].every(validQuestion)) bad('an invalid question in ' + k);
  }
}

function validReading(path, r) {
  const bad = what => { throw new Error(`${path}: text "${r.id}" has ${what}`); };
  for (const f of ['title', 'titleAr', 'level']) if (!nonEmpty(r[f])) bad('missing ' + f);
  if (!Array.isArray(r.text) || !r.text.length || !r.text.every(nonEmpty)) bad('no text');
  if (!Array.isArray(r.translation) || r.translation.length !== r.text.length) bad('a translation that does not match the text paragraphs');
  if (!Array.isArray(r.questions) || r.questions.length < 3 || !r.questions.every(validQuestion)) bad('fewer than 3 valid questions');
}
const SETS = ['ordering', 'construction', 'missing', 'correction'];
const TASKS = ['paragraph', 'email', 'description', 'opinion'];
function validExercise(path, x) {
  const bad = what => { throw new Error(`${path}: exercise "${x.id}" has ${what}`); };
  for (const f of ['title', 'titleAr', 'level']) if (!nonEmpty(x[f])) bad('missing ' + f);
  if (SETS.includes(x.type)) {
    if (!Array.isArray(x.questions) || x.questions.length < 3 || !x.questions.every(validQuestion)) bad('fewer than 3 valid questions');
  } else if (TASKS.includes(x.type)) {
    if (!nonEmpty(x.prompt) || !nonEmpty(x.promptAr)) bad('no prompt');
    if (!nonEmpty(x.model) || !nonEmpty(x.modelNoteAr)) bad('no sample answer');
    if (!Number.isInteger(x.minWords) || x.minWords < 1) bad('no minWords');
    if (!Array.isArray(x.checklist) || !x.checklist.length) bad('no checklist');
    if (x.model.trim().split(/\s+/).length < x.minWords) bad('a sample answer shorter than minWords');
  } else bad('unknown type "' + x.type + '"');
}

const IPA = /^\/.+\/$/;
function validListening(path, x) {
  const bad = what => { throw new Error(`${path}: listening item "${x.id}" has ${what}`); };
  for (const f of ['title', 'titleAr', 'level']) if (!nonEmpty(x[f])) bad('missing ' + f);
  if (x.kind === 'dialogue') {
    if (!Array.isArray(x.lines) || x.lines.length < 4 || !x.lines.every(l => nonEmpty(l.who) && nonEmpty(l.en) && nonEmpty(l.ar))) bad('fewer than 4 complete lines');
    if (!Array.isArray(x.questions) || x.questions.length < 3 || !x.questions.every(validQuestion)) bad('fewer than 3 valid questions');
  } else if (x.kind === 'expressions') {
    if (!Array.isArray(x.items) || x.items.length < 5 || !x.items.every(i => nonEmpty(i.en) && nonEmpty(i.ar))) bad('fewer than 5 complete phrases');
  } else if (x.kind === 'dictation') {
    if (!Array.isArray(x.sentences) || x.sentences.length < 4 || !x.sentences.every(i => nonEmpty(i.en) && nonEmpty(i.ar))) bad('fewer than 4 complete sentences');
  } else bad('unknown kind "' + x.kind + '"');
}
function validSpeaking(path, x) {
  const bad = what => { throw new Error(`${path}: speaking item "${x.id}" has ${what}`); };
  for (const f of ['title', 'titleAr', 'level']) if (!nonEmpty(x[f])) bad('missing ' + f);
  if (x.kind === 'sound') {
    if (!nonEmpty(x.explainAr) || !Array.isArray(x.tipsAr) || x.tipsAr.length < 2) bad('no explanation or tips');
    if (!Array.isArray(x.words) || x.words.length < 4 || !x.words.every(w => nonEmpty(w.w) && IPA.test(w.ipa || ''))) bad('fewer than 4 words with IPA');
  } else if (x.kind === 'pairs') {
    if (!nonEmpty(x.explainAr) || !Array.isArray(x.pairs) || x.pairs.length < 4) bad('fewer than 4 pairs');
    if (!x.pairs.every(p => nonEmpty(p.a?.w) && nonEmpty(p.b?.w) && IPA.test(p.a.ipa || '') && IPA.test(p.b.ipa || '') && p.a.w !== p.b.w)) bad('an incomplete pair');
  } else if (x.kind === 'expressions') {
    if (!Array.isArray(x.items) || x.items.length < 5 || !x.items.every(i => nonEmpty(i.en) && nonEmpty(i.ar))) bad('fewer than 5 complete phrases');
  } else bad('unknown kind "' + x.kind + '"');
}

export function validate(store, path, items) {
  if (!Array.isArray(items)) throw new Error(`${path}: must be an array`);
  const ids = new Set(), words = new Set();
  for (const it of items) {
    if (!it || typeof it.id !== 'string' || !it.id) throw new Error(`${path}: entry without a string id`);
    if (ids.has(it.id)) throw new Error(`${path}: duplicate id "${it.id}"`);
    ids.add(it.id);
    if (store === 'words') {
      const w = String(it.word || '').trim().toLowerCase();
      if (!w || !Array.isArray(it.meanings) || !it.meanings.length) throw new Error(`${path}: "${it.id}" needs a word and meanings`);
      if (words.has(w)) throw new Error(`${path}: duplicate word "${w}" (put extra meanings in one entry)`);
      words.add(w);
    }
    if (store === 'grammar') validGrammar(path, it);
    if (store === 'readings') validReading(path, it);
    if (store === 'exercises') validExercise(path, it);
    if (store === 'dialogues') validListening(path, it);
    if (store === 'speaking') validSpeaking(path, it);
  }
}

export async function importContent() {
  const manifest = await fetchJSON('content/manifest.json');
  const version = manifest.contentVersion + '|' + unlockedPacks().join(',');   // a newly unlocked pack triggers an import
  const done = await get('meta', 'contentVersion');
  if (done && done.value === version) return { skipped: true };

  const data = Object.fromEntries(CONTENT_STORES.map(s => [s, []]));
  const loaded = await Promise.all(manifest.files.filter(f => isUnlocked(f.pack)).map(async f => {
    if (!CONTENT_STORES.includes(f.store)) throw new Error(`Unknown store "${f.store}" for ${f.path}`);
    return { ...f, items: await fetchJSON(f.path) };
  }));
  for (const f of loaded) data[f.store].push(...f.items);
  for (const s of CONTENT_STORES) validate(s, `store ${s}`, data[s]);

  await replaceMany(data);
  await put('meta', { key: 'contentVersion', value: version });
  return { skipped: false, counts: Object.fromEntries(CONTENT_STORES.map(s => [s, data[s].length])) };
}
