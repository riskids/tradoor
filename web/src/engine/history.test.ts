/// <reference lib="deno.ns" />
/**
 * A series held from before — by a chart once shown, a call, a row looked
 * at — and asked for again. The exchange is faked; nothing here touches a
 * network.
 *
 * Run with `deno task test`; tsc skips this file (see tsconfig exclude).
 */
import { assertEquals } from 'jsr:@std/assert@1';
import { concatCols, emptyCols, sameCols, Series } from './history.ts';
import { monthBars } from './history.ts';
import { anchorBars } from './history.ts';
import { parseMarket } from '../lib/markets.ts';

const MINUTE = 60_000;

/** Binance's perpetual klines of a minute up to `until`, the forming one included, as its REST answers. */
function fakeBinance(until: () => number): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = ((input: string | URL | Request) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const limit = Number(url.searchParams.get('limit'));
    const end = Math.min(Number(url.searchParams.get('endTime') ?? until()), until());
    const start = Number(url.searchParams.get('startTime') ?? end - (limit - 1) * MINUTE);
    const rows: unknown[][] = [];
    for (let t = Math.ceil(start / MINUTE) * MINUTE; t <= end && rows.length < limit; t += MINUTE) rows.push([t, '1', '2', '0.5', '1.5', '10']);
    // The newest `limit` of them, as Binance answers an end time.
    return Promise.resolve(new Response(JSON.stringify(url.searchParams.has('startTime') ? rows : rows.slice(-limit)), { status: 200 }));
  }) as typeof fetch;
  return () => void (globalThis.fetch = real);
}

Deno.test('a series asked for again takes in the bars that closed since it was loaded', async () => {
  const now = Date.now();
  // Loaded when the exchange had nothing past five minutes ago.
  let until = now - 5 * MINUTE;
  const restore = fakeBinance(() => until);
  try {
    const series = new Series('binance-perp:BTCUSDT|1m', parseMarket('binance-perp:BTCUSDT')!, '1m', 'exchange', []);
    await series.ensure(20);
    const held = series.cols.time[series.cols.time.length - 1]!;
    assertEquals(held < now - 5 * MINUTE, true, 'the first load ends five minutes back');
    // Now, asked for again by the next chart to show it.
    until = now;
    await series.ensure(20);
    const newest = series.cols.time[series.cols.time.length - 1]!;
    // The last closed minute: the one before the minute forming now.
    assertEquals(newest, Math.floor(now / MINUTE) * MINUTE - MINUTE, 'the bars closed since are in');
  } finally {
    restore();
  }
});

Deno.test('bars brought again unchanged are known as the same, and one changed figure is not', () => {
  const cols = (close: number[]) => ({ time: Float64Array.from(close.map((_, i) => i * 60_000)), open: Float64Array.from(close), high: Float64Array.from(close), low: Float64Array.from(close), close: Float64Array.from(close), volume: Float64Array.from(close.map(() => 1)), taker_buy_volume: Float64Array.from(close.map(() => NaN)) });
  assertEquals(sameCols(cols([1, 2, 3]), cols([1, 2, 3])), true);
  assertEquals(sameCols(cols([1, 2, 3]), cols([1, 2, 4])), false, 'the last close');
  assertEquals(sameCols(cols([1, 2, 3]), cols([1, 2])), false, 'a bar more');
  assertEquals(sameCols(cols([9, 2, 3]), cols([1, 2, 3])), false, 'an older bar put right');
  assertEquals(sameCols(emptyCols(), concatCols([emptyCols()])), true);
});

Deno.test('monthly vwap asks for every bar back to the first of the month', () => {
  const now = Date.UTC(2026, 11, 8, 12);
  assertEquals(monthBars('ema:50,wvwap', MINUTE, now), 0, 'not without the study');
  assertEquals(monthBars('ema:50, mvwap:1:2:3', MINUTE, now), 7.5 * 1440 + 100);
  assertEquals(monthBars('mvwap', 30 * MINUTE, Date.UTC(2026, 11, 31, 23, 59)), 31 * 48 + 100, 'more than the 1,500 a chart opens with');
});

Deno.test('weekly vwap asks for every bar back to monday, and with monthly the older anchor', () => {
  const friday = Date.UTC(2026, 11, 11, 12); // Monday was 7 December
  assertEquals(anchorBars('ema:50,dvwap', MINUTE, friday), 0, 'not without either study');
  assertEquals(anchorBars('wvwap:1:2:3', MINUTE, friday), 4.5 * 1440 + 100, 'more than the 1,500 a chart opens with');
  assertEquals(anchorBars('wvwap,mvwap', MINUTE, friday), 10.5 * 1440 + 100, 'the month opened before the week');
  assertEquals(anchorBars('wvwap,mvwap', MINUTE, Date.UTC(2026, 11, 2, 12)), 2.5 * 1440 + 100, 'the week opened before the month');
});

Deno.test('a series says while older bars are on their way, and tells its readers when no more are', async () => {
  const real = globalThis.fetch;
  // An exchange holding 700 closed minutes and the forming one, as Kraken holds its latest 720.
  const floor = Math.floor(Date.now() / MINUTE) * MINUTE - 700 * MINUTE;
  globalThis.fetch = ((input: string | URL | Request) => {
    const q = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).searchParams;
    const rows: unknown[][] = [];
    for (let t = Math.max(floor, Math.ceil(Number(q.get('startTime') ?? floor) / MINUTE) * MINUTE); t <= Number(q.get('endTime') ?? Date.now()); t += MINUTE) rows.push([t, '1', '2', '0.5', '1.5', '10']);
    return Promise.resolve(new Response(JSON.stringify(rows.slice(-Number(q.get('limit'))))));
  }) as typeof fetch;
  try {
    const series = new Series('binance-perp:ETHUSDT|1m', parseMarket('binance-perp:ETHUSDT')!, '1m', 'exchange', []);
    // Back to a week's open, say: more than the exchange has.
    await series.ensure(5_000);
    assertEquals([series.cols.time.length, series.filling, series.exhausted], [600, 1, false], 'a first screen, the rest behind it');
    const told = await new Promise<number>((resolve) => {
      const release = series.subscribe(() => {
        if (series.filling) return;
        release();
        resolve(series.cols.time.length);
      });
    });
    assertEquals([told, series.cols.time[0], series.exhausted], [700, floor, true], 'every bar there is, and word that it is all');

    // Nothing behind the first screen: nothing on its way.
    const small = new Series('binance-perp:SOLUSDT|1m', parseMarket('binance-perp:SOLUSDT')!, '1m', 'exchange', []);
    await small.ensure(20);
    assertEquals(small.filling, 0);
  } finally {
    globalThis.fetch = real;
  }
});
