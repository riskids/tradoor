/// <reference lib="deno.ns" />
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { DURATIONS, repeats, soundOf, SOUNDS } from './alert-sounds.ts';

Deno.test('an alert plays the sound it names, and the default for one unknown', () => {
  assertEquals(soundOf('bell').id, 'bell');
  assertEquals(soundOf(undefined).id, 'chime', 'an alert made before sounds could be chosen');
  assertEquals(soundOf('gone-in-a-later-build').id, 'chime');
});

Deno.test('a sound repeats to fill its duration, and plays once for none', () => {
  assertEquals(repeats(0, 1), 1);
  assertEquals(repeats(10, 1), 10);
  assertEquals(repeats(10, 1.6), 7);
  assertEquals(DURATIONS.map(([secs]) => secs), [0, 10, 30, 60], 'none longer than the server takes');
});

Deno.test('every sound has an id the server takes and ends before it repeats', () => {
  assertEquals(new Set(SOUNDS.map((s) => s.id)).size, SOUNDS.length);
  for (const s of SOUNDS) {
    assert(/^[a-z0-9-]{1,24}$/.test(s.id) && s.id !== 'none', s.id);
    for (const [at, hz, secs] of s.notes) assert(at >= 0 && hz > 0 && at + secs <= s.period, `${s.id} overlaps its next playing`);
  }
});
