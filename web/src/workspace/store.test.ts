import { assert } from 'jsr:@std/assert';
import { localIsOurs } from './store.ts';

Deno.test('a layout kept in this browser is only opened with when it is this browser’s', () => {
  assert(localIsOurs('abc123', 'abc123'), 'the copy this browser saved');
  assert(localIsOurs(null, 'abc123'), 'a copy from before the stamp existed is this browser’s own');
  assert(
    !localIsOurs('abc123', 'def456'),
    'pasting another browser’s id asks for their layout: opening with this one would save it over theirs',
  );
});

import { assertEquals } from 'jsr:@std/assert';
import { DEFAULT_LAYOUT, layoutIdFor, layoutSummary, localKeyFor, resolveLayoutId } from '../lib/layout.ts';

Deno.test('layout id: URL, then tab, then browser, then default; bad ids skipped', () => {
  assertEquals(resolveLayoutId('?layout=a', 'b', 'c'), 'a');
  assertEquals(resolveLayoutId('', 'b', 'c'), 'b');
  assertEquals(resolveLayoutId('', null, 'c'), 'c');
  assertEquals(resolveLayoutId('', null, null), DEFAULT_LAYOUT);
  assertEquals(resolveLayoutId('?layout=Bad Id!', 'b', 'c'), 'b');
});

Deno.test('local key: default keeps the old key, others get their own', () => {
  assertEquals(localKeyFor('default'), 'workspace-tv5');
  assertEquals(localKeyFor('htf-white-x1'), 'workspace-tv5:htf-white-x1');
});

Deno.test('summary reads as TradingView writes it', () => {
  assertEquals(layoutSummary('binance-perp:BTCUSDT', '4h'), 'BTCUSDT.P, 240');
  assertEquals(layoutSummary('binance-spot:ETHUSDT', '15m'), 'ETHUSDT, 15');
  assertEquals(layoutSummary('binance-spot:ETHUSDT', '1d'), 'ETHUSDT, D');
  assertEquals(layoutSummary('binance-spot:ETHUSDT', '1w'), 'ETHUSDT, W');
});

Deno.test('generated ids are valid and unique-looking', () => {
  const re = /^[a-z0-9][a-z0-9-]{0,63}$/;
  for (const n of ['HTF White', 'main', '  ', '!!!', 'ü'.repeat(100), 'a'.repeat(100)]) {
    const id = layoutIdFor(n);
    if (!re.test(id)) throw new Error(`bad id ${id} for ${n}`);
  }
  if (!layoutIdFor('HTF White').startsWith('htf-white-')) throw new Error('slug first');
});

import { doc, marketOf, setPanelMarket, setPanelTimeframe, timeframeOf } from './store.ts';

Deno.test('a timeframe is set on one panel alone, though its link group still shares the market', () => {
  const [a, b] = Object.values(doc.panels).filter((p) => p.type === 'chart');
  assert(a && b && a.link && a.link === b.link, 'the default layout links its two charts');
  const before = timeframeOf(b);
  const next = before === '4h' ? '1h' : '4h';
  // Every change schedules a save; nothing is to be written from a test.
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
  try {
    setPanelTimeframe(a.id, next);
    assertEquals([timeframeOf(a), timeframeOf(b)], [next, before]);
    setPanelMarket(a.id, 'bybit-perp:ETHUSDT');
    assertEquals(marketOf(b), 'bybit-perp:ETHUSDT');
  } finally {
    globalThis.setTimeout = timeout;
  }
});

Deno.test('a ticker chosen for one panel is that panel’s alone: it leaves the group, which keeps its market', () => {
  const [a, b] = Object.values(doc.panels).filter((p) => p.type === 'chart');
  assert(a && b && a.link && a.link === b.link, 'both charts start in one group');
  const before = marketOf(b);
  const next = before === 'binance-perp:SOLUSDT' ? 'binance-perp:BTCUSDT' : 'binance-perp:SOLUSDT';
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
  try {
    setPanelMarket(a.id, next, true);
    assertEquals([marketOf(a), a.link, marketOf(b)], [next, null, before]);
  } finally {
    globalThis.setTimeout = timeout;
  }
});

import { addPanel, newPanel, tabsOf } from './model.ts';
import { update, watchlistFor } from './store.ts';

Deno.test('the watchlist the arrow keys walk stays the same one after a step takes the chart out of its group', () => {
  const chart = Object.values(doc.panels).find((p) => p.type === 'chart' && p.link);
  const first = Object.values(doc.panels).find((p) => p.type === 'watchlist');
  assert(chart?.link && first && first.link === chart.link, 'a chart linked with the default watchlist');
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
  try {
    // A second list, not linked, showing beside the first.
    const other = newPanel('watchlist');
    update((d) => addPanel(d, other, tabsOf(d.root, first.id)!.id, 'bottom'));
    const walked = watchlistFor(chart);
    assertEquals(walked?.id, first.id);
    setPanelMarket(chart.id, marketOf(chart) === 'binance-perp:SOLUSDT' ? 'binance-perp:BTCUSDT' : 'binance-perp:SOLUSDT', true);
    assertEquals([doc.panels[chart.id]!.link, watchlistFor(doc.panels[chart.id]!)?.id], [null, first.id]);
    assertEquals(watchlistFor(doc.panels[other.id]!)?.id, other.id, 'a focused watchlist walks itself');
  } finally {
    globalThis.setTimeout = timeout;
  }
});

import { validate } from './model.ts';
import { setPanelLink } from './store.ts';

Deno.test('a chart linked with the second watchlist walks that one, before and after a ticker of its own', () => {
  const chart = Object.values(doc.panels).find((p) => p.type === 'chart');
  const first = Object.values(doc.panels).find((p) => p.type === 'watchlist');
  assert(chart && first);
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
  try {
    const second = newPanel('watchlist', { link: 'red' });
    update((d) => addPanel(d, second, tabsOf(d.root, first.id)!.id, 'bottom'));
    setPanelLink(chart.id, 'red');
    assertEquals(watchlistFor(doc.panels[chart.id]!)?.id, second.id, 'by its link, not the first list');
    for (const market of ['binance-perp:ETHUSDT', 'binance-perp:SOLUSDT']) {
      setPanelMarket(chart.id, market, true);
      assertEquals([doc.panels[chart.id]!.link, watchlistFor(doc.panels[chart.id]!)?.id], [null, second.id]);
    }
    assertEquals(doc.links.red.market === 'binance-perp:SOLUSDT', false, 'the group keeps its market');
    // Saved and read back, it still walks that list.
    const read = validate(JSON.parse(JSON.stringify(doc)))!;
    assertEquals(read.panels[chart.id]!.walks, second.id);
    // A link chosen by hand decides again.
    setPanelLink(chart.id, first.link);
    assertEquals(watchlistFor(doc.panels[chart.id]!)?.id, first.id);
  } finally {
    globalThis.setTimeout = timeout;
  }
});

import { activate } from './model.ts';
import { focusPanel, targetChart } from './store.ts';

Deno.test('a chart left behind another tab is not the one a watchlist drives', () => {
  const [a, b] = Object.values(doc.panels).filter((p) => p.type === 'chart');
  const tabs = tabsOf(doc.root, b!.id)!;
  const other = tabs.panels.find((id) => id !== b!.id);
  assert(a && b && other, 'the default layout keeps its second chart in a group with another panel');
  const timeout = globalThis.setTimeout;
  globalThis.setTimeout = (() => 0) as unknown as typeof setTimeout;
  try {
    focusPanel(b.id);
    assertEquals(targetChart(true)?.id, b.id, 'the chart last used, while it shows');
    update((d) => activate(d, tabs.id, other));
    assertEquals(targetChart(true)?.id, a.id, 'the chart on screen once that one is hidden');
    update((d) => activate(d, tabs.id, b.id));
    assertEquals(targetChart(true)?.id, b.id, 'and the one last used again when it is back');
  } finally {
    globalThis.setTimeout = timeout;
  }
});
