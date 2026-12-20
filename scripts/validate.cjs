const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
global.window = {};
require(path.join(dist, 'data.js'));
const { LESSONS, QUESTIONS, VOCAB } = window;
assert.equal(LESSONS.length, 25);
assert.equal(QUESTIONS.length, 39);
assert.equal(VOCAB.length, 18);
const ids = new Set(LESSONS.map(x => x.id));
assert.equal(ids.size, LESSONS.length);
const questionIds = new Set(QUESTIONS.map(x => x.id));
assert.equal(questionIds.size, QUESTIONS.length);
for (const lesson of LESSONS) {
  assert(QUESTIONS.some(q => q.topic === lesson.id));
  assert(!lesson.pdf && !lesson.source, 'Public build must not reference private PDFs');
}
for (const question of QUESTIONS) {
  assert(ids.has(question.topic));
  assert.equal(question.options.length, 4);
  assert.equal(question.explain.length, 4);
  assert(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < 4);
  assert(question.translation);
}
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
for (const asset of ['style.css','data.js','app.js']) {
  assert(html.includes('"'+asset+'"') || html.includes('"'+asset+'?v='), 'Missing static asset '+asset);
  assert(fs.existsSync(path.join(dist, asset)));
}
const files = fs.readdirSync(dist);
assert.deepEqual(files.sort(), ['.nojekyll','app.js','data.js','index.html','style.css'].sort());
console.log('✓ Validated 25 lessons, 39 questions, 18 vocabulary cards and public-safe static assets.');
