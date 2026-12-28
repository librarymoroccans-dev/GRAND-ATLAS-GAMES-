// Unit tests (pure logic) + content and translation checks. Run: node tests/unit.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.document = { documentElement: { dataset: {} }, querySelector: () => null };
globalThis.matchMedia = () => ({ matches: false });

let pass = 0, failed = 0;
const ok = (c, m) => { c ? pass++ : (failed++, console.log('✗ FAIL:', m)); if (c) console.log('✓', m); };
const J = f => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);

// ---- SM-2
const { newCard, grade, statusOf, DAY } = await import('../js/core/srs.js');
const T0 = 1e12;
let c = newCard('x', T0); const iv = [];
for (let i = 0; i < 5; i++) { c = grade(c, 'good', T0); iv.push(c.interval); }
ok(iv.every((v, i) => !i || v > iv[i - 1]), `correct answers lengthen intervals (${iv.join(', ')} days)`);
ok(grade(c, 'again', T0).due - T0 === 10 * 60000, 'Again returns in 10 minutes');
ok(grade(newCard('a', T0), 'easy', T0).interval > grade(newCard('b', T0), 'good', T0).interval, 'Easy waits longer than Good');
ok(grade(newCard('a', T0), 'hard', T0).ease < 2.5 && grade(newCard('a', T0), 'easy', T0).ease > 2.5, 'Hard lowers and Easy raises the ease factor');
let d = newCard('d', T0); for (let i = 0; i < 4; i++) d = grade(d, 'again', T0);
ok(d.status === 'difficult' && d.ease >= 1.3, 'repeated misses make a word Difficult (ease never below 1.3)');
ok(statusOf(undefined) === 'new' && statusOf(c) === 'mastered', 'status: new and mastered');
let threw = false; try { grade(c, 'bogus'); } catch { threw = true; }
ok(threw, 'unknown answer is rejected');

// ---- word comparison
const { compareWords } = await import('../js/core/diff.js');
ok(compareWords("She has a red car!", 'she has a RED car').ok, 'comparison ignores case and punctuation');
const cm = compareWords('we goes to school', 'We go to school.');
ok(!cm.ok && cm.marks.some(m => m.state === 'extra' && m.w === 'goes') && cm.marks.some(m => m.state === 'missing' && m.w === 'go'), 'comparison finds wrong and missing words');
ok(compareWords('', 'hello there').accuracy === 0, 'empty answer scores 0');

// ---- level estimate
const { estimateLevel } = await import('../js/core/levels.js');
ok(estimateLevel({}).estimate === null, 'no data → no level');
ok(estimateLevel({ A1: { total: 19, correct: 19 } }).estimate === null, '19 answers are not enough');
ok(estimateLevel({ A1: { total: 20, correct: 14 } }).estimate === 'A1', '14/20 (70%) reaches A1');
ok(estimateLevel({ A1: { total: 20, correct: 13 } }).estimate === null, '13/20 (65%) does not');
ok(estimateLevel({ A1: { total: 12, correct: 5 }, B1: { total: 30, correct: 29 } }).estimate === null, 'a weak lower level blocks a higher one');
ok(estimateLevel({ A1: { total: 20, correct: 18 }, A2: { total: 20, correct: 16 } }).estimate === 'A2', 'highest reached level is the estimate');

// ---- full CEFR placement diagnostic scoring
const { estimatePlacement } = await import('../js/core/placement.js');
const placementPass = estimatePlacement({ A1:{total:8,correct:7}, A2:{total:8,correct:6}, B1:{total:8,correct:7}, B2:{total:8,correct:6}, C1:{total:8,correct:6} });
ok(placementPass.estimate === 'C1', 'placement reaches C1 when every band meets 75%');
const placementBlocked = estimatePlacement({ A1:{total:8,correct:8}, A2:{total:8,correct:5}, B1:{total:8,correct:8}, B2:{total:8,correct:8}, C1:{total:8,correct:8} });
ok(placementBlocked.estimate === 'A1', 'a weak lower band blocks higher placement');
ok(estimatePlacement({}).estimate === null, 'placement with no evidence returns no level');

// ---- content
const manifest = J('content/manifest.json');
const stores = {};
for (const f of manifest.files) (stores[f.store] ||= []).push(...J(f.path));
const { validate } = await import('../js/db/importer.js');
for (const [s, items] of Object.entries(stores)) { try { validate(s, s, items); ok(true, `${s}: ${items.length} items pass validation`); } catch (e) { ok(false, `${s}: ${e.message}`); } }
const allIds = Object.values(stores).flat().map(x => x.id);
ok(new Set(allIds).size === allIds.length, 'every content id is unique across all stores');
ok(stores.words.every(w => /^\/.+\/$/.test(w.ipa) && /[\u0600-\u06FF]/.test(w.ar) && w.meanings.every(m => /[\u0600-\u06FF]/.test(m.exampleAr) && /^[A-Z]/.test(m.example))), 'every word has IPA, an Arabic translation and capitalised examples with Arabic');
const cats = ['daily-life', 'work-business', 'education', 'travel', 'food', 'health', 'technology', 'society', 'emotions', 'communication', 'politics', 'economics', 'nature', 'relationships'];
ok(stores.words.every(w => cats.includes(w.category) && ['A1', 'A2', 'B1', 'B2', 'C1'].includes(w.level)), 'every word has a valid level and category');
const wordText = stores.words.map(w => w.word.toLowerCase());
ok(new Set(wordText).size === wordText.length, 'no duplicate words');
const arabicOnly = stores.readings.every(r => r.translation.every(p => /[\u0600-\u06FF]/.test(p)));
ok(arabicOnly, 'every reading translation is Arabic');

// ---- translations
const en = J('content/i18n/en.json'), ar = J('content/i18n/ar.json');
const missingAr = Object.keys(en).filter(k => !(k in ar)), missingEn = Object.keys(ar).filter(k => !(k in en));
ok(!missingAr.length && !missingEn.length, `English and Arabic have the same ${Object.keys(en).length} interface strings${missingAr.length ? ' — missing in ar: ' + missingAr : ''}${missingEn.length ? ' — missing in en: ' + missingEn : ''}`);
ok(Object.entries(ar).every(([k, v]) => (v.match(/\{\w+\}/g) || []).sort().join() === (en[k].match(/\{\w+\}/g) || []).sort().join()), 'Arabic strings keep the same {placeholders}');
const used = new Set();
for (const f of walk(path.join(root, 'js'))) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9_.\-]+[a-zA-Z0-9])'/g)) used.add(m[1]);
const unknown = [...used].filter(k => !(k in en));
ok(!unknown.length, `every t('key') used in code exists${unknown.length ? ': ' + unknown : ''}`);
const emptyAr = Object.entries(ar).filter(([, v]) => !String(v).trim());
ok(!emptyAr.length, 'no empty translations');

console.log(`\n${pass} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
