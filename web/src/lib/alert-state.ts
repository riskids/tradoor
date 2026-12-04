/**
 * Why an alert is in the state it is in. Apart from `alert-rules`, which every
 * page loads to watch prices: only the alerts panel says this, so only its
 * chunk carries the words.
 */
import type { Timed } from './alert-rules';

/** An alert's state in TradingView's words: Active, or Stopped and why. */
export function stateLabel(a: Timed, now: number): string {
  if (a.active) return 'Active';
  // A restart clears the last trigger, so one that fires once and still has it
  // was stopped by it; one that fires every time is never stopped by a trigger.
  if (!a.everyTime && a.triggeredAt !== null) return 'Stopped — Triggered';
  return a.expiresAt != null && a.expiresAt <= now ? 'Stopped — Expired' : 'Stopped — Manually';
}
