/// <reference lib="deno.ns" />
import { assertEquals } from 'jsr:@std/assert@1';
import { stateLabel } from './alert-state.ts';

Deno.test('a stopped alert says why it stopped', () => {
  const now = 1_800_000_000_000;
  assertEquals(stateLabel({ active: true, triggeredAt: now - 5 }, now), 'Active');
  assertEquals(stateLabel({ active: false, triggeredAt: now - 5 }, now), 'Stopped — Triggered');
  assertEquals(stateLabel({ active: false, triggeredAt: null }, now), 'Stopped — Manually');
  assertEquals(stateLabel({ active: false, everyTime: true, triggeredAt: now - 5 }, now), 'Stopped — Manually', 'a trigger never stops one that fires every time');
  assertEquals(stateLabel({ active: false, triggeredAt: null, expiresAt: now - 1 }, now), 'Stopped — Expired');
  assertEquals(stateLabel({ active: false, everyTime: true, triggeredAt: now - 5, expiresAt: now - 1 }, now), 'Stopped — Expired', 'it fired, and then ran out');
  assertEquals(stateLabel({ active: false, triggeredAt: now - 5, expiresAt: now - 1 }, now), 'Stopped — Triggered', 'the trigger stopped it before the expiry could');
});
