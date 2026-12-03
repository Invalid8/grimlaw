import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, concepts, conceptsIn, mentions, queryTerms, saysWhy, score, tagAtoms } from '../src/search.mjs';
import { composeBrief, firstSentence } from '../src/brief.mjs';

const book = { name: 'b', role: 'personal', nerves: {
  _about: 'not a concept',
  mobile: ['mobile', 'ios', 'app'],
  touch: ['tap', 'press'],
  numbers: ['stat', 'count-up'],
  timing: [' ms', 'fps'],
  video: ['video', 'film', 'promo', 'scene', 'shot', 'edit'],
  link: ['↗'],
} };
const C = concepts([book]);
const atom = (id, title, body) => ({ id, ref: id, kind: 'law', title, body, book, keywords: [], links: { derived_from: [], example_of: [], related: [] } });

test('a nerve word matches whole words in any form, never the inside of another word', () => {
  assert.deepEqual(conceptsIn('the kiosk shows its status as it happens', C), []);
  assert.deepEqual(conceptsIn('iOS: the row was tapped twice', C), ['mobile', 'touch']);
  assert.deepEqual(conceptsIn('Tapping it, pressed; two stats.', C), ['touch', 'numbers']);
  assert.deepEqual(conceptsIn('fades in 200 ms ↗', C), ['timing', 'link']);
  assert.equal(mentions('anything', []), false);
});

test('the other words of one concept count once, so a page full of them does not beat the direct answer', () => {
  const atoms = tagAtoms([
    atom('crowd', 'Film, promo, scene, shot, edit', 'A film, a promo, a scene, a shot, an edit.'),
    atom('answer', 'Music in a video', 'The music starts before the picture and stays under the voice, so nothing is drowned out.'),
    ...Array.from({ length: 12 }, (_, i) => atom(`other${i}`, 'Buttons are large', 'At least 44 points.')),
  ], C);
  const got = score(buildIndex(atoms), queryTerms('video music', C), new Map(atoms.map((a) => [a.id, a]))).map((r) => r.a.id);
  assert.equal(got[0], 'answer');
});

const config = { owner: 'Ada', domains: ['layout'], media: { mobile: ['phone', 'app'], web: ['page', 'landing', 'browser'], video: ['promo'], dashboard: ['admin'] }, mediaWithin: { dashboard: ['web'] } };
const shelf = { ...book, config };
const law = (id, scope, title, more = {}) => ({ ...atom(id, title, `${title}, and here is why.`), book: shelf, status: 'approved', domain: 'layout', force: 'always', basis: 'taste', scope, ...more, links: { derived_from: [], example_of: [], related: [], superseded_by: [], amends: [], exception_to: [], ...more.links } });
const brief = (task) => {
  const atoms = tagAtoms([
    law('phone', 'mobile', 'An app never shows its name in an app screen'), law('film', 'video', 'A web app is shown moving in a promo'),
    law('url', 'web', 'Where you are lives in the address'), law('tool', 'dashboard', 'Staff lists open on what is live'),
    law('slop', 'universal', 'Avoid the generic look', { force: 'never' }), law('map', 'universal', 'Dark land on a dark map', { force: 'default' }), law('where', 'web', 'The address keeps where you are'), law('ref', 'universal', 'Look at the references first', { force: 'always' }),
    law('orbit', 'project:Orbit', 'Orbit web app is orange', { force: 'spec' }), law('story', 'universal', 'An Orbit story is short', { domain: 'orbit' }),
    { ...law('lens', undefined, 'Could this be a template?', { links: { derived_from: ['slop'] } }), kind: 'lens', keywords: ['always'] },
  ], C);
  const r = composeBrief({ books: [shelf], atoms, byId: new Map(atoms.map((a) => [a.id, a])), C }, task);
  return { ...r.picked, thin: r.thin, text: r.text };
};

const laws = (picked) => picked.law.filter((id) => id !== 'ref');

test('a vague task gets the laws of what it is made for, and your hard rules', () => {
  const web = brief('building a web app');
  assert.equal(web.law[0], 'ref');
  assert.deepEqual(laws(web), ['where', 'url']);
  assert.deepEqual(web.base, ['slop']);
  assert.deepEqual(laws(brief('make an app')), ['phone']);
  assert.ok(brief('a web app for phone and laptop').law.includes('url'));
  assert.deepEqual(laws(brief('design a landing page')), ['where', 'url']);
  assert.deepEqual(laws(brief('a dashboard')), ['tool', 'where', 'url']);
  assert.ok(brief('the map on a web page').law.includes('map'));
  assert.ok(brief('an Orbit web app').law.includes('orbit'));
});

test('a brief says when the book has nothing made for the task', () => {
  const vague = brief('building a web app');
  assert.ok(vague.thin);
  assert.match(vague.text, /## What the book does not know\n\n.*ask Ada for a reference/);
  assert.equal(brief('where you are lives in the address of a web page').thin, false);
});

test('a brief asks whether work continues an approved design, and leaves it out of a new direction', () => {
  assert.match(brief('a landing page for Orbit').text, /## Ask this first[\s\S]*approved design for Orbit/);
  const next = brief('a new direction: a landing page for Orbit');
  assert.match(next.text, /## A new direction/);
  assert.ok(!next.law.includes('orbit') && !next.law.includes('story'));
  assert.doesNotMatch(brief('a landing page').text, /Ask this first|A new direction/);
});

test('a law is never cut inside a word', () => {
  assert.equal(firstSentence('A rule that is short and whole. Then more.'), 'A rule that is short and whole.');
  const long = `${'A long rule that keeps going '.repeat(20)}until here.`, cut = firstSentence(long);
  assert.ok(cut.length <= 321 && cut.endsWith('…'));
  assert.ok(long.startsWith(cut.slice(0, -1)) && long[cut.length - 1] === ' ');
});

test('praise that does not say why is noticed', () => {
  for (const said of ['great work', 'Great!', 'this is ugly']) assert.equal(saysWhy(said), false, said);
  for (const said of ['love how the border moves around the title', 'feels too fady']) assert.equal(saysWhy(said), true, said);
});

test('a brief gives what a law adds to its title, and asks for a look only in a book about looks', () => {
  const rule = { ...law('slide', 'universal', 'Transitions are short'), body: 'Transitions are short. No crossfades between steps; slide instead.' };
  const text = (domains) => composeBrief({ books: [{ ...shelf, config: { ...config, domains } }], atoms: tagAtoms([{ ...rule, book: shelf }], C), byId: new Map([['slide', rule]]), C }, 'a database migration').text;
  assert.match(text(['api', 'tests']), /Transitions are short\*\* \(slide\): No crossfades between steps; slide instead\./);
  assert.doesNotMatch(text(['api', 'tests']), /What the book does not know/);
  assert.match(text(['layout']), /What the book does not know/);
});
