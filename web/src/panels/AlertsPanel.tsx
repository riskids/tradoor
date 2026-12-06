/**
 * Price alerts as TradingView lists them: every alert with its state — Active,
 * or Stopped and why (triggered, expired, by hand) — and a log of what fired.
 * An alert is made from the chart's price axis (the clock by the crosshair's
 * price) or here, where it is also told how often to fire and when to expire.
 */
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from 'solid-js';
import { setOverlay } from '../app/ui';
import { lastPrice } from '../engine/client';
import { conditionLabel, CONDITIONS, rose } from '../lib/alert-rules';
import { DURATIONS, playSound, SOUNDS, stopSound } from '../lib/alert-sounds';
import { stateLabel } from '../lib/alert-state';
import {
  alertState,
  clearAlertLog,
  clearAlerts,
  createAlert,
  deleteAlert,
  digitsFor,
  editAlert,
  lastNotify,
  markLogSeen,
  openMarket,
  restartAlert,
  restartAllAlerts,
  stopAlert,
  titleOf,
  unread,
} from '../lib/alerts';
import { api, errorText, type Alert, type AlertCondition, type AlertNotify } from '../lib/api';
import { useDismiss } from '../lib/dismiss';
import { ExchangeLogo, exchangeOfVenue } from '../lib/exchanges';
import { formatPrice } from '../lib/format';
import { Icon } from '../lib/icons';
import { parseMarket, symbolOf } from '../lib/markets';
import { formatAlertTime } from '../lib/timezone';
import { toast } from '../lib/toasts';
import type { AlertSort, AlertsPanelState } from '../workspace/model';
import { marketOf, patchPanel, targetChart } from '../workspace/store';

const SORTS: { value: AlertSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'symbol', label: 'By symbol' },
  { value: 'state', label: 'Active first' },
];

/** The alert being made or edited in the form. */
interface Form {
  id: number | null;
  market: string;
  condition: AlertCondition;
  price: string;
  message: string;
  /** TradingView's Trigger: every time, or only once. */
  everyTime: boolean;
  /** TradingView's Expiration: `''` open-ended, `keep` the one it has, else hours from now. */
  expiry: string;
  /** The expiry `keep` keeps. */
  expiresAt: number | null;
  /** TradingView's Notifications: how it tells the reader it fired. */
  notify: AlertNotify;
}

/** Hours from now an alert may be set to expire in, and how each reads. */
const EXPIRIES: [hours: number, label: string][] = [
  [1, '1 hour'],
  [24, '1 day'],
  [168, '1 week'],
  [720, '30 days'],
];

const failed = (what: string) => (e: unknown) => toast({ tone: 'warn', title: what, body: errorText(e) });

function MarketTag(props: { market: string }) {
  return (
    <span class="al-market">
      <ExchangeLogo exchange={exchangeOfVenue(parseMarket(props.market)?.venue ?? 'binance')} size={12} />
      {symbolOf(props.market)}
    </span>
  );
}

/** Which way the price came to the level: green up, red down, nothing unknown. */
function Way(props: { condition: AlertCondition; level: number; startPrice: number | null }) {
  const way = () => rose(props.condition, props.level, props.startPrice);
  return (
    <Show when={way() !== null}>
      <span class={way() ? 'bull' : 'bear'}>{way() ? '▲' : '▼'} </span>
    </Show>
  );
}

export function AlertsPanel(props: { panel: AlertsPanelState }) {
  const id = props.panel.id;
  const [query, setQuery] = createSignal('');
  const [searching, setSearching] = createSignal(false);
  const [menu, setMenu] = createSignal(false);
  const [form, setForm] = createSignal<Form | null>(null);
  useDismiss(menu, () => setMenu(false));

  const tab = () => props.panel.tab;
  const setTab = (t: 'alerts' | 'log') => {
    patchPanel(id, { tab: t });
    if (t === 'log') markLogSeen();
  };
  // A log shown is a log read.
  createEffect(() => {
    if (tab() === 'log' && alertState.log.length) markLogSeen();
  });

  const matches = (market: string, text: string) => {
    const q = query().trim().toUpperCase();
    return !q || market.toUpperCase().includes(q) || text.toUpperCase().includes(q);
  };

  const alerts = createMemo(() => {
    const list = alertState.alerts.filter((a) => matches(a.market, a.message ?? ''));
    const sort = props.panel.sort;
    return [...list].sort((a, b) => {
      if (sort === 'symbol') return symbolOf(a.market).localeCompare(symbolOf(b.market)) || b.id - a.id;
      if (sort === 'state') return Number(b.active) - Number(a.active) || b.id - a.id;
      return b.id - a.id;
    });
  });
  const log = createMemo(() => alertState.log.filter((l) => matches(l.market, l.message ?? '')));
  const stopped = () => alertState.alerts.filter((a) => !a.active).length;

  // The bot is set up on this server but this browser never linked a chat, so
  // everything that fires goes nowhere: the panel says so rather than keeping
  // the quiet to itself.
  const [telegramMissing, setTelegramMissing] = createSignal(false);
  // Whether there is a bot at all: only then does an alert have a Telegram to opt out of.
  const [telegramOn, setTelegramOn] = createSignal(false);
  const readTelegram = async () => {
    try {
      const state = await api.telegram();
      setTelegramOn(state.enabled);
      setTelegramMissing(state.enabled && state.chats.length === 0);
    } catch {
      setTelegramMissing(false);
    }
  };
  void readTelegram();
  const telegramTimer = setInterval(() => void readTelegram(), 60_000);
  onCleanup(() => clearInterval(telegramTimer));

  /** A new alert on the chart in use, at its last price. */
  const newAlert = () => {
    const chart = targetChart();
    if (!chart) return;
    const market = marketOf(chart);
    const p = lastPrice(chart.id);
    const price = p && p.market === market ? formatPrice(p.price, digitsFor(market, p.price)).replaceAll(',', '') : '';
    setForm({ id: null, market, condition: 'crossing', price, message: '', everyTime: false, expiry: '', expiresAt: null, notify: lastNotify() ?? {} });
  };
  // An expiry still ahead is kept unless changed; one already past is dropped.
  const formOf = (a: Alert, id: number | null): Form => {
    const ahead = a.expiresAt != null && a.expiresAt > Date.now();
    return { id, market: a.market, condition: a.condition, price: String(a.price), message: a.message ?? '', everyTime: !!a.everyTime, expiry: ahead ? 'keep' : '', expiresAt: ahead ? a.expiresAt : null, notify: a.notify ?? {} };
  };
  const edit = (a: Alert) => setForm(formOf(a, a.id));
  const closeForm = () => (stopSound(), setForm(null));
  const setNotify = (patch: AlertNotify) => {
    const f = form();
    if (f) setForm({ ...f, notify: { ...f.notify, ...patch } });
  };
  /** TradingView's Clone: a new alert set as this one is, to change before it is made. */
  const clone = (a: Alert) => setForm(formOf(a, null));

  /** What the market costs now, which says which way a level is reached. */
  const marketPrice = (market: string): number | undefined => {
    const chart = targetChart();
    const p = chart && lastPrice(chart.id);
    return p && p.market === market && Number.isFinite(p.price) ? p.price : undefined;
  };

  const save = async () => {
    const f = form();
    if (!f) return;
    const price = Number(f.price.replaceAll(',', ''));
    if (!(price > 0)) {
      toast({ tone: 'warn', title: 'Enter a price above zero' });
      return;
    }
    const atPrice = marketPrice(f.market);
    const expiresAt = f.expiry === '' ? null : f.expiry === 'keep' ? f.expiresAt : Date.now() + Number(f.expiry) * 3_600_000;
    const timing = { everyTime: f.everyTime, expiresAt, notify: f.notify };
    try {
      if (f.id === null) await createAlert(f.market, f.condition, price, f.message.trim() || null, atPrice, timing);
      else await editAlert(f.id, { condition: f.condition, price, message: f.message.trim() || null, atPrice, ...timing });
      closeForm();
    } catch (e) {
      failed(f.id === null ? 'Alert not created' : 'Alert not saved')(e);
    }
  };

  const run = (f: () => Promise<void>, what: string) => () => {
    setMenu(false);
    f().catch(failed(what));
  };
  const triggered = (n: number) => `${n} stopped alert${n === 1 ? '' : 's'}`;
  const entries = (n: number) => `${n} log ${n === 1 ? 'entry' : 'entries'}`;
  const restartTriggered = run(restartAllAlerts, 'Alerts not restarted');
  const deleteTriggered = () => {
    if (confirm(`Delete ${triggered(stopped())}?`)) run(() => clearAlerts('stopped'), 'Alerts not deleted')();
    else setMenu(false);
  };
  const clearLog = () => {
    if (confirm(`Clear ${entries(alertState.log.length)}?`)) run(clearAlertLog, 'Log not cleared')();
    else setMenu(false);
  };

  return (
    <div class="panelcol al">
      <div class="al-tabs">
        <button classList={{ on: tab() === 'alerts' }} onClick={() => setTab('alerts')}>
          Alerts
        </button>
        <button classList={{ on: tab() === 'log' }} onClick={() => setTab('log')}>
          Log
          <Show when={unread() > 0}>
            <span class="al-badge">{unread()}</span>
          </Show>
        </button>
      </div>
      <Show when={telegramMissing()}>
        <button class="al-notice" onClick={() => setOverlay({ kind: 'settings' })}>
          ▲ Alerts are not going to Telegram — this browser has no chat linked. Connect it in Settings.
        </button>
      </Show>
      <div class="toolbar">
        <Show when={tab() === 'alerts'}>
          <button class="iconbtn" data-tip="Create an alert on the chart's market" onClick={newAlert}>
            <Icon name="alarm" size={14} />
          </button>
        </Show>
        <Show when={searching()} fallback={<span class="spacer" />}>
          <input class="al-search" placeholder="Search" value={query()} ref={(el) => setTimeout(() => el.focus())} onInput={(e) => setQuery(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Escape' && (setQuery(''), setSearching(false))} />
        </Show>
        <button class="iconbtn" classList={{ on: searching() }} data-tip="Search" onClick={() => (setSearching(!searching()), setQuery(''))}>
          <Icon name="search" size={13} />
        </button>
        <Show when={tab() === 'alerts'}>
          <button
            class="iconbtn"
            data-tip={`Sort: ${SORTS.find((s) => s.value === props.panel.sort)?.label}`}
            onClick={() => patchPanel(id, { sort: SORTS[(SORTS.findIndex((s) => s.value === props.panel.sort) + 1) % SORTS.length]!.value })}
          >
            <Icon name="sort" size={13} />
          </button>
        </Show>
        <span class="al-more">
          <button class="iconbtn" data-tip="More" onClick={() => setMenu(!menu())}>
            <Icon name="more" size={14} stroke={3} />
          </button>
          <Show when={menu()}>
            <div class="menu" style={{ right: '0', top: '24px' }} onPointerDown={(e) => e.stopPropagation()}>
              <button disabled={!stopped()} onClick={restartTriggered}>
                Restart all stopped
              </button>
              <button disabled={!stopped()} onClick={deleteTriggered}>
                Delete all stopped
              </button>
              <button disabled={!alertState.log.length} onClick={clearLog}>
                Clear log
              </button>
              <hr />
              <button
                disabled={!alertState.alerts.length}
                onClick={() => {
                  if (!confirm(`Delete all ${alertState.alerts.length} alerts?`)) return;
                  run(() => clearAlerts('all'), 'Alerts not deleted')();
                }}
              >
                Delete all alerts
              </button>
            </div>
          </Show>
        </span>
      </div>

      {/* The log's clean-up in sight rather than only under the menu. */}
      <Show when={tab() === 'log' && alertState.log.length > 0}>
        <div class="al-bulk">
          <span>{alertState.log.length === 1 ? '1 entry' : `${alertState.log.length} entries`}</span>
          <button class="del" onClick={clearLog}>
            <Icon name="trash" size={12} />
            <span>Clear log</span>
          </button>
        </div>
      </Show>

      <Show when={form()}>
        {(f) => (
          <form
            class="al-form"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div class="al-form-title">
              {f().id === null ? 'New alert' : 'Edit alert'} · <MarketTag market={f().market} />
            </div>
            <label>
              Condition
              <select value={f().condition} onChange={(e) => setForm({ ...f(), condition: e.currentTarget.value as AlertCondition })}>
                <For each={CONDITIONS}>{(c) => <option value={c.value}>{c.label}</option>}</For>
              </select>
            </label>
            <label>
              Price
              <input inputmode="decimal" value={f().price} onInput={(e) => setForm({ ...f(), price: e.currentTarget.value })} />
            </label>
            <label>
              Trigger
              <select value={f().everyTime ? '1' : ''} onChange={(e) => setForm({ ...f(), everyTime: e.currentTarget.value === '1' })}>
                <option value="">Only once</option>
                <option value="1">Once per minute</option>
              </select>
            </label>
            <label>
              Expiration
              <select value={f().expiry} onChange={(e) => setForm({ ...f(), expiry: e.currentTarget.value })}>
                <Show when={f().expiresAt}>
                  <option value="keep">{formatAlertTime(f().expiresAt!)}</option>
                </Show>
                <option value="">Open-ended</option>
                <For each={EXPIRIES}>{([hours, label]) => <option value={hours}>In {label}</option>}</For>
              </select>
            </label>
            <label>
              Message
              <input placeholder="Optional" maxLength={280} value={f().message} onInput={(e) => setForm({ ...f(), message: e.currentTarget.value })} />
            </label>
            <label>
              Sound
              <span class="al-sound">
                <select aria-label="Sound" value={f().notify.sound ?? SOUNDS[0]!.id} onChange={(e) => (setNotify({ sound: e.currentTarget.value }), playSound(e.currentTarget.value))}>
                  <option value="none">None</option>
                  <For each={SOUNDS}>{(s) => <option value={s.id}>{s.label}</option>}</For>
                </select>
                <button type="button" class="tb" disabled={f().notify.sound === 'none'} data-tip="Play the sound" aria-label="Play the sound" onClick={() => playSound(f().notify.sound)}>
                  ▶
                </button>
              </span>
            </label>
            <label>
              Play for
              <select disabled={f().notify.sound === 'none'} value={f().notify.soundSecs ?? 0} onChange={(e) => setNotify({ soundSecs: Number(e.currentTarget.value) })}>
                <For each={DURATIONS}>{([secs, label]) => <option value={secs}>{label}</option>}</For>
              </select>
            </label>
            <div class="al-field" role="group" aria-label="Notifications">
              Notify
              <span class="al-checks">
                <label data-tip="A notice in the corner of the page">
                  <input type="checkbox" checked={f().notify.popup !== false} onChange={(e) => setNotify({ popup: e.currentTarget.checked })} />
                  Pop-up
                </label>
                <label data-tip="A notification from the system when this tab is out of sight. The browser asks for permission once.">
                  <input type="checkbox" checked={f().notify.push !== false} onChange={(e) => setNotify({ push: e.currentTarget.checked })} />
                  Push notification
                </label>
                <Show when={telegramOn()}>
                  <label data-tip="A message to the chats linked in Settings, sent with no tab open too">
                    <input type="checkbox" checked={f().notify.telegram !== false} onChange={(e) => setNotify({ telegram: e.currentTarget.checked })} />
                    Telegram
                  </label>
                </Show>
              </span>
            </div>
            <div class="al-form-actions">
              <button type="button" class="tb" onClick={closeForm}>
                Cancel
              </button>
              <button type="submit" class="tb on">
                {f().id === null ? 'Create' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </Show>

      <div class="scroll">
        <Show when={tab() === 'alerts'}>
          <For each={alerts()} fallback={<div class="empty">{alertState.error ? `▲ ${alertState.error}` : query() ? 'No alert matches.' : 'No alerts. Hover the chart’s price axis and click the clock, or use the clock above.'}</div>}>
            {(a) => (
              <div class="al-row" classList={{ stopped: !a.active }} onClick={() => openMarket(a.market)}>
                <div class="al-title">
                  <Way condition={a.condition} level={a.price} startPrice={a.startPrice} />
                  {titleOf(a)}
                </div>
                <Show when={a.message}>
                  <div class="al-message">{a.message}</div>
                </Show>
                <div class="al-sub">
                  <MarketTag market={a.market} />
                  <span class="dim">•</span>
                  <span class="al-state" classList={{ active: a.active, stopped: !a.active }}>
                    {stateLabel(a, Date.now())}
                  </span>
                  <Show when={a.everyTime}>
                    <span class="dim">• Once per minute</span>
                  </Show>
                  <Show when={a.triggeredAt}>
                    <span class="dim">
                      • {a.active ? 'Last ' : ''}
                      {formatAlertTime(a.triggeredAt!)}
                    </span>
                  </Show>
                  <Show when={a.active && a.expiresAt}>
                    <span class="dim">• Expires {formatAlertTime(a.expiresAt!)}</span>
                  </Show>
                </div>
                <div class="al-actions" onClick={(e) => e.stopPropagation()}>
                  <Show
                    when={!a.active}
                    fallback={
                      <button data-tip="Stop" aria-label="Stop" onClick={() => stopAlert(a.id).catch(failed('Alert not stopped'))}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                          <path d="M7 7h10v10H7z" />
                        </svg>
                      </button>
                    }
                  >
                    <button data-tip="Restart" aria-label="Restart" onClick={() => restartAlert(a.id).catch(failed('Alert not restarted'))}>
                      <Icon name="reset" size={13} />
                    </button>
                  </Show>
                  <button data-tip="Clone" aria-label="Clone" onClick={() => clone(a)}>
                    <Icon name="copy" size={13} />
                  </button>
                  <button data-tip="Edit" aria-label="Edit" onClick={() => edit(a)}>
                    <Icon name="pencil" size={13} />
                  </button>
                  <button class="del" data-tip="Delete" aria-label="Delete" onClick={() => deleteAlert(a.id).catch(failed('Alert not deleted'))}>
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            )}
          </For>
        </Show>
        <Show when={tab() === 'log'}>
          <For each={log()} fallback={<div class="empty">Nothing has triggered yet.</div>}>
            {(l) => (
              <div class="al-row" onClick={() => openMarket(l.market)}>
                <div class="al-title">
                  <Way condition={l.condition} level={l.price} startPrice={l.startPrice} />
                  {titleOf(l)}
                </div>
                <Show when={l.message}>
                  <div class="al-message">{l.message}</div>
                </Show>
                <div class="al-sub">
                  <MarketTag market={l.market} />
                  <span class="dim">•</span>
                  <span>
                    {conditionLabel(l.condition)} at {formatPrice(l.value, digitsFor(l.market, l.value))}
                  </span>
                  <span class="dim">• {formatAlertTime(l.time)}</span>
                </div>
              </div>
            )}
          </For>
        </Show>
      </div>
    </div>
  );
}
