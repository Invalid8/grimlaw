import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex, concepts, conceptsIn, mentions, queryTerms, score, tagAtoms } from '../src/search.mjs';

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
