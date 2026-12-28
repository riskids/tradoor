/// <reference lib="deno.ns" />
import { assertEquals } from 'jsr:@std/assert@1';
import { studyAlertKey, studyAlertOf, studyAlertValue } from './study-alerts.ts';

Deno.test('a study alert is off, on as before, or on with what was chosen', () => {
  assertEquals(studyAlertOf(undefined), null, 'no key, no alert');
  assertEquals(studyAlertOf('1'), {}, 'one saved before it could choose: everything on, the default sound once');
  assertEquals(studyAlertOf('not json'), {}, 'unreadable is still on');
  assertEquals(studyAlertValue({}), '1', 'nothing chosen is stored as it always was');
  const chosen = { message: 'loud', sound: 'siren', soundSecs: 10, popup: false, push: false };
  assertEquals(studyAlertOf(studyAlertValue(chosen)), chosen, 'what was chosen comes back');
  assertEquals(studyAlertValue({ popup: true, push: true, soundSecs: 0, message: '' }), '1', 'the defaults are not stored');
});

Deno.test('a stored study alert keeps only what an alert may hold', () => {
  assertEquals(studyAlertOf('{"sound":"bell","soundSecs":6000,"telegram":false,"extra":1,"popup":"no"}'), { sound: 'bell' });
  assertEquals(studyAlertOf(JSON.stringify({ message: 'x'.repeat(400) }))!.message!.length, 280);
  // The longest value an alert is stored as fits what a layout keeps for one (700, in workspace/model).
  const longest = studyAlertValue({ message: '"'.repeat(400), sound: 'x'.repeat(24), soundSecs: 60, popup: false, push: false });
  assertEquals(longest.length <= 700, true, `${longest.length} characters`);
});

Deno.test('the stored value is what the chart hands to tell when a bar closes at the level', () => {
  const id = 'volcandle:0:0:15:25:35';
  assertEquals(studyAlertKey(id, `${id}:lvl2_up`), `${id}/lvl2_up.alert`);
  // The chart reads it with `Object(JSON.parse(value))`: the fields `tell` takes, or none of them for `1`.
  assertEquals(Object(JSON.parse(studyAlertValue({ message: 'Absorption', sound: 'siren', soundSecs: 30, popup: false }))), { message: 'Absorption', sound: 'siren', soundSecs: 30, popup: false });
  assertEquals(Object(JSON.parse(studyAlertValue({}))).sound, undefined, 'one left as it was: the default sound, once');
  assertEquals(studyAlertValue({ message: '   ', push: false }), '{"push":false}', 'a message of spaces is none');
  assertEquals(studyAlertValue({ message: 'a\nb' }).includes('\n'), false, 'one line: study styles go to the engine a line each');
});
