/**
 * When a price alert fires, and how it is named — TradingView's conditions and
 * wording: `ETHFIUSDT.P Crossing 0.6223`.
 */
import type { AlertCondition } from './api';
import { formatPrice } from './format';
import { isPerp, symbolOf } from './markets';

export const CONDITIONS: { value: AlertCondition; label: string }[] = [
  { value: 'crossing', label: 'Crossing' },
  { value: 'crossing_up', label: 'Crossing Up' },
  { value: 'crossing_down', label: 'Crossing Down' },
  { value: 'greater', label: 'Greater Than' },
  { value: 'less', label: 'Less Than' },
];

export const conditionLabel = (c: AlertCondition): string => CONDITIONS.find((x) => x.value === c)?.label ?? c;

/**
 * Whether a move from `prev` to `cur` fires an alert at `level`. A cross needs
 * a price on each side, so the first price seen (`prev` null) only arms it;
 * reaching the level exactly counts, as TradingView counts it.
 */
export function fires(condition: AlertCondition, level: number, prev: number | null, cur: number): boolean {
  switch (condition) {
    case 'greater':
      return cur > level;
    case 'less':
      return cur < level;
    case 'crossing_up':
      return prev !== null && prev < level && cur >= level;
    case 'crossing_down':
      return prev !== null && prev > level && cur <= level;
    case 'crossing':
      return prev !== null && ((prev < level && cur >= level) || (prev > level && cur <= level));
  }
}

/** The soonest an "every time" alert fires again: once a minute, as TradingView's. */
export const EVERY_MS = 60_000;

/** What says when an alert fires and why it stopped. */
export interface Timed {
  active: boolean;
  everyTime?: boolean;
  expiresAt?: number | null;
  triggeredAt: number | null;
}

/**
 * Whether an alert may fire at `now`: not once its expiry has passed, and one
 * that fires every time only a minute after its last. The server holds every
 * watcher to the same two rules.
 */
export function mayFire(a: Timed, now: number): boolean {
  if (a.expiresAt != null && a.expiresAt <= now) return false;
  return !(a.everyTime && a.triggeredAt !== null && now - a.triggeredAt < EVERY_MS);
}

/**
 * Which way the price came to the level: true it rose to it, false it fell,
 * null when nothing says. The price the level was set from decides it — set it
 * above the market and reaching it is a rise — and without that the condition
 * does, leaving a bare crossing with nothing to say.
 */
export function rose(condition: AlertCondition, level: number, startPrice: number | null): boolean | null {
  if (startPrice !== null && startPrice !== level) return startPrice < level;
  if (condition === 'greater' || condition === 'crossing_up') return true;
  if (condition === 'less' || condition === 'crossing_down') return false;
  return null;
}

/** A market as TradingView names it: `BTCUSDT.P` for a perpetual. */
export const tvName = (market: string): string => (isPerp(market) ? `${symbolOf(market)}.P` : symbolOf(market));

export function alertTitle(a: { market: string; condition: AlertCondition; price: number }, digits?: number): string {
  return `${tvName(a.market)} ${conditionLabel(a.condition)} ${formatPrice(a.price, digits)}`;
}
