/**
 * The terminal layout: splits with draggable gutters, tab groups, and docking
 * by dragging a tab onto another group's centre or edge.
 */
import { createEffect, createSignal, For, lazy, Match, on, onCleanup, Show, Switch, type JSX } from 'solid-js';
import { covered, dragging, mobileMenu, setDragging, setJournalOpen, setMobile, setMobileMenu, setOverlay, setTrainingOpen } from '../app/ui';
import { useDismiss } from '../lib/dismiss';
import { unread } from '../lib/alerts';
import { Icon, type IconName } from '../lib/icons';
import { symbolOf } from '../lib/markets';
import { tfLabel } from '../lib/timeframes';
import { ChartPanel } from '../panels/ChartPanel';
import { WatchlistPanel } from '../panels/WatchlistPanel';
import { activate, addPanel, LINK_COLORS, movePanel, newPanel, PANEL_TITLE, PANEL_TYPES, railPick, removePanel, setSizes, tabsOf, type DropZone, type LayoutNode, type Panel, type PanelType, type SplitNode, type TabsNode } from './model';
import { doc, focusedPanelId, focusPanel, marketOf, setPanelLink, targetChart, timeframeOf, update } from './store';

// Side panels, fetched when a layout shows one: the chart and watchlist come first.
const ValuesPanel = lazy(() => import('../panels/ValuesPanel').then((m) => ({ default: m.ValuesPanel })));
const AlertsPanel = lazy(() => import('../panels/AlertsPanel').then((m) => ({ default: m.AlertsPanel })));
const LiquidationsPanel = lazy(() => import('../panels/LiquidationsPanel').then((m) => ({ default: m.LiquidationsPanel })));
const FlowPanel = lazy(() => import('../panels/FlowPanel').then((m) => ({ default: m.FlowPanel })));
const SignalsPanel = lazy(() => import('../panels/SignalsPanel').then((m) => ({ default: m.SignalsPanel })));

/** Smallest a cell may be dragged to, in pixels. */
const MIN_CELL = 90;

export function panelTitle(p: Panel): string {
  if (p.type === 'watchlist') return 'Watchlist';
  if (p.type === 'alerts') return 'Alerts';
  // Flow and Signal list what the server follows, whatever chart they drive.
  if (p.type === 'flow') return 'Flow';
  if (p.type === 'signals') return 'Signal';
  const label = `${symbolOf(marketOf(p))} ${tfLabel(timeframeOf(p))}`;
  if (p.type === 'chart') return p.tpo ? `TPO · ${label}` : label;
  return `${PANEL_TITLE[p.type]} · ${label}`;
}

/** Phones and narrow windows: one chart and a menu, not splits. */
const MOBILE_QUERY = '(max-width: 760px)';

function useMedia(query: string): () => boolean {
  const media = matchMedia(query);
  const [matches, setMatches] = createSignal(media.matches);
  const change = () => setMatches(media.matches);
  media.addEventListener('change', change);
  onCleanup(() => media.removeEventListener('change', change));
  return matches;
}

export function Layout() {
  const narrow = useMedia(MOBILE_QUERY);
  createEffect(() => setMobile(narrow()));
  onCleanup(() => setMobile(false));
  return (
    <div class="workspace" classList={{ mobile: narrow(), covered: covered() }}>
      <Show when={narrow()} fallback={<NodeView node={doc.root} />}>
        <MobileShell />
      </Show>
    </div>
  );
}

/**
 * A phone shows one chart and nothing else. The panels a wide screen keeps
 * beside it wait behind the menu button in the chart's toolbar, and open over
 * the chart until they are closed — the shape every phone charting app has,
 * for the reason all of them have it: splits and tab strips want a mouse and
 * a wide screen, and on a phone they leave no chart to read.
 *
 * The saved layout is untouched: turn the phone or widen the window and the
 * splits are back as they were. A panel the layout never had is added as a tab
 * beside the chart the first time it is asked for, which is where it belongs
 * when that window is wide again.
 */
function MobileShell() {
  const [sheet, setSheet] = createSignal<string | null>(null);
  const charts = (): Panel[] => Object.values(doc.panels).filter((p) => p.type === 'chart');
  const chart = (): Panel | null => targetChart() ?? charts()[0] ?? null;
  const open = () => {
    const id = sheet();
    return id ? doc.panels[id] : undefined;
  };

  // Choosing a market in the watchlist is what the sheet was opened for, so it
  // closes itself rather than leaving the chart behind it unseen.
  createEffect(on(() => { const c = chart(); return c && marketOf(c); }, () => setSheet(null), { defer: true }));

  const show = (type: PanelType) => {
    setMobileMenu(false);
    const held = Object.values(doc.panels).find((p) => p.type === type);
    if (held) {
      setSheet(held.id);
      return;
    }
    const from = chart();
    const panel = newPanel(type, from ? { link: from.link, market: marketOf(from), timeframe: timeframeOf(from) } : undefined);
    update((d) => addPanel(d, panel, from ? (tabsOf(d.root, from.id)?.id ?? null) : null, 'center'));
    setSheet(panel.id);
  };

  // A workspace with no chart has nowhere to put the menu button, which the
  // chart's toolbar carries: it gets a chart, and the phone its top row back.
  const addChart = () => {
    const panel = newPanel('chart');
    update((d) => addPanel(d, panel, null, 'center'));
    focusPanel(panel.id);
  };

  const overlay = (kind: 'palette' | 'settings' | 'help' | 'referrals') => () => {
    setMobileMenu(false);
    setOverlay({ kind });
  };

  return (
    <>
      <Show
        when={chart()}
        fallback={
          <div class="mempty">
            <p>This workspace has no chart.</p>
            <button class="tb" onClick={addChart}>Open one</button>
          </div>
        }
      >
        {(panel) => (
          <div class="panelbody" onPointerDown={() => focusPanel(panel().id)}>
            <PanelView panel={panel()} />
          </div>
        )}
      </Show>

      <Show when={open()}>
        {(panel) => (
          <section class="msheet">
            <header class="mhead">
              <span class="grow">{panelTitle(panel())}</span>
              <button class="iconbtn" aria-label="Close" onClick={() => setSheet(null)}>
                <Icon name="close" size={15} />
              </button>
            </header>
            <div class="panelbody">
              <PanelView panel={panel()} />
            </div>
          </section>
        )}
      </Show>

      <Show when={mobileMenu()}>
        <div class="mscrim" onClick={() => setMobileMenu(false)} />
        <nav class="mdrawer">
          {/* Charts have their own section below: `tpo` is one of them, and
              asking for it here would make a new one every time. */}
          <For each={PANEL_TYPES.filter((t) => t !== 'chart' && t !== 'tpo')}>
            {(type) => (
              <button onClick={() => show(type)}>
                <span class="grow">{PANEL_TITLE[type]}</span>
                <Show when={type === 'alerts' && unread() > 0}>
                  <span class="al-badge">{unread()}</span>
                </Show>
              </button>
            )}
          </For>
          <Show when={charts().length > 1}>
            <hr />
            <div class="cap">Charts</div>
            <For each={charts()}>
              {(c) => (
                <button
                  classList={{ cur: c.id === chart()?.id }}
                  onClick={() => {
                    // The chart in use is one its group shows, so a chart picked from behind another tab comes to the front of it.
                    update((d) => activate(d, tabsOf(d.root, c.id)!.id, c.id));
                    focusPanel(c.id);
                    setMobileMenu(false);
                  }}
                >
                  {panelTitle(c)}
                </button>
              )}
            </For>
          </Show>
          <hr />
          <button
            onClick={() => {
              setTrainingOpen(false);
              setJournalOpen(true);
              setMobileMenu(false);
            }}
          >
            Journal
          </button>
          <button
            onClick={() => {
              setJournalOpen(false);
              setTrainingOpen(true);
              setMobileMenu(false);
            }}
          >
            Training
          </button>
          <button onClick={overlay('palette')}>Commands</button>
          <button onClick={overlay('settings')}>Settings</button>
          <button onClick={overlay('help')}>Shortcuts</button>
          <hr />
          <button class="ref-item" onClick={overlay('referrals')}>
            <Icon name="gift" size={15} />
            <span class="grow">Partner exchanges</span>
          </button>
        </nav>
      </Show>
    </>
  );
}

function NodeView(props: { node: LayoutNode }) {
  return (
    <Switch>
      <Match when={props.node.kind === 'split' && (props.node as SplitNode)}>{(node) => <SplitView node={node()} />}</Match>
      <Match when={props.node.kind === 'tabs' && (props.node as TabsNode)}>{(node) => <TabsView node={node()} />}</Match>
    </Switch>
  );
}

function SplitView(props: { node: SplitNode }) {
  let el!: HTMLDivElement;
  /** Sizes while a gutter is being dragged; committed once, on release. */
  const [live, setLive] = createSignal<number[] | null>(null);
  const [active, setActive] = createSignal(-1);
  const sizes = () => live() ?? props.node.sizes;

  const startDrag = (index: number, e: PointerEvent) => {
    e.preventDefault();
    const gutter = e.currentTarget as HTMLElement;
    gutter.setPointerCapture(e.pointerId);
    const row = props.node.dir === 'row';
    const rect = el.getBoundingClientRect();
    const total = row ? rect.width : rect.height;
    const start = row ? e.clientX : e.clientY;
    const initial = [...props.node.sizes];
    const pair = initial[index]! + initial[index + 1]!;
    const min = Math.min(pair / 2, MIN_CELL / total);
    setActive(index);
    const move = (ev: PointerEvent) => {
      const delta = ((row ? ev.clientX : ev.clientY) - start) / total;
      const a = Math.max(min, Math.min(pair - min, initial[index]! + delta));
      const next = [...initial];
      next[index] = a;
      next[index + 1] = pair - a;
      setLive(next);
    };
    const end = () => {
      gutter.removeEventListener('pointermove', move);
      gutter.removeEventListener('pointerup', end);
      gutter.removeEventListener('pointercancel', end);
      const final = live();
      setLive(null);
      setActive(-1);
      if (final) update((d) => setSizes(d, props.node.id, final));
    };
    gutter.addEventListener('pointermove', move);
    gutter.addEventListener('pointerup', end);
    gutter.addEventListener('pointercancel', end);
  };

  return (
    <div ref={el} class={`split ${props.node.dir}`}>
      <For each={props.node.children}>
        {(child, i) => (
          <>
            <Show when={i() > 0}>
              <div class="gutter" classList={{ active: active() === i() - 1 }} onPointerDown={(e) => startDrag(i() - 1, e)} />
            </Show>
            {/* Scaled: grow factors summing under one leave a gap, as they would beside a cell folded to its rail. */}
            <div class="cell" style={{ flex: `${(sizes()[i()] ?? 1) * 1000} 1 0` }}>
              <NodeView node={child} />
            </div>
          </>
        )}
      </For>
    </div>
  );
}

const HINT: Record<DropZone, JSX.CSSProperties> = {
  center: { inset: '0' },
  left: { left: '0', top: '0', bottom: '0', width: '50%' },
  right: { right: '0', top: '0', bottom: '0', width: '50%' },
  top: { left: '0', right: '0', top: '0', height: '50%' },
  bottom: { left: '0', right: '0', bottom: '0', height: '50%' },
};

function zoneAt(e: DragEvent, el: HTMLElement): DropZone {
  const r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const y = (e.clientY - r.top) / r.height;
  const edge = Math.min(x, 1 - x, y, 1 - y);
  if (edge > 0.22) return 'center';
  if (edge === x) return 'left';
  if (edge === 1 - x) return 'right';
  return edge === y ? 'top' : 'bottom';
}

const RAIL_ICON: Record<PanelType, IconName> = { chart: 'path', watchlist: 'list', tpo: 'vrvp', values: 'info', liquidations: 'droplet', flow: 'indicators', signals: 'send', alerts: 'alarm' };

function TabsView(props: { node: TabsNode }) {
  const [zone, setZone] = createSignal<DropZone | null>(null);
  const [adding, setAdding] = createSignal(false);
  useDismiss(adding, () => setAdding(false));
  const active = () => doc.panels[props.node.active];
  const focused = () => props.node.panels.includes(focusedPanelId() ?? '');

  const drop = (where: DropZone) => {
    const id = dragging();
    setZone(null);
    setDragging(null);
    if (id) update((d) => movePanel(d, id, props.node.id, where));
  };

  const addHere = (type: PanelType, where: DropZone) => {
    setAdding(false);
    const from = active();
    const panel = newPanel(type, from ? { link: from.link, market: marketOf(from), timeframe: timeframeOf(from) } : undefined);
    update((d) => addPanel(d, panel, props.node.id, where));
    focusPanel(panel.id);
  };

  // One panel in the group: its tab bar carries nothing worth a row of its
  // own — TradingView shows none — so it collapses to a hairline, reachable
  // on hover or while its own menu is open.
  const solo = () => props.node.panels.length <= 1;
  // TradingView's right panel: a group of side panels (no chart or TPO among
  // them) shows a title bar and keeps its switcher as an icon rail on the right.
  const rail = () => !solo() && props.node.panels.every((id) => {
    const t = doc.panels[id]?.type;
    return t !== undefined && t !== 'chart' && (t as string) !== 'tpo';
  });
  // Folded to the rail by a click on the showing panel's icon. Only a group
  // that has a rail can be: one that lost it shows, or nothing could open it.
  const shut = () => rail() && props.node.hidden === true;

  return (
    <div class="tabs" classList={{ focused: focused(), solo: solo(), sidebar: rail(), shut: shut() }} onPointerDown={() => focusPanel(props.node.active)}>
      <div
        class="tabstrip"
        classList={{ forced: adding() }}
        onDragOver={(e) => {
          if (!dragging()) return;
          e.preventDefault();
          setZone(null);
        }}
        onDrop={(e) => {
          e.preventDefault();
          drop('center');
        }}
      >
        <Show
          when={rail()}
          fallback={
            <div class="tablist">
              <For each={props.node.panels}>{(id) => <Tab id={id} tabs={props.node} />}</For>
            </div>
          }
        >
          <span class="sidetitle">{active() ? panelTitle(active()!) : ''}</span>
        </Show>
        <div class="tabtools">
          <button class="iconbtn" data-tip="Add a panel, or split this group" onPointerDown={(e) => e.stopPropagation()} onClick={() => setAdding((v) => !v)}>
            <Icon name="more" size={13} />
          </button>
          <Show when={adding()}>
            <div class="menu" style={{ right: '0', top: '21px' }} onPointerDown={(e) => e.stopPropagation()}>
              <button onClick={() => addHere(active()?.type ?? 'chart', 'right')}>
                Split right<span class="dim">this group</span>
              </button>
              <button onClick={() => addHere(active()?.type ?? 'chart', 'bottom')}>
                Split down<span class="dim">this group</span>
              </button>
              <hr />
              <For each={PANEL_TYPES}>
                {(type) => (
                  <button onClick={() => addHere(type, 'center')}>
                    {PANEL_TITLE[type]}
                    <span class="dim">new tab</span>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
      <div class="tabsbody">
      <div class="panelbody">
        <Show when={!shut() && active()} keyed>
          {(panel) => <PanelView panel={panel} />}
        </Show>
        <Show when={dragging()}>
          <div
            class="dropcover"
            onDragOver={(e) => {
              e.preventDefault();
              setZone(zoneAt(e, e.currentTarget));
            }}
            onDragLeave={() => setZone(null)}
            onDrop={(e) => {
              e.preventDefault();
              drop(zoneAt(e, e.currentTarget));
            }}
          >
            <Show when={zone()}>{(z) => <div class="drophint" style={HINT[z()]} />}</Show>
          </div>
        </Show>
      </div>
      <Show when={rail()}>
        <div class="siderail">
          <For each={props.node.panels}>{(id) => <RailButton id={id} tabs={props.node} />}</For>
        </div>
      </Show>
      </div>
    </div>
  );
}

function RailButton(props: { id: string; tabs: TabsNode }) {
  const panel = () => doc.panels[props.id];
  return (
    <Show when={panel()}>
      {(p) => (
        <button
          class="sidebtn"
          classList={{ active: props.tabs.active === props.id && !props.tabs.hidden }}
          aria-expanded={props.tabs.active === props.id && !props.tabs.hidden}
          draggable={true}
          data-tip={`${panelTitle(p())} — click again to hide, middle-click to close, drag to dock elsewhere`}
          onDragStart={(e) => {
            e.dataTransfer?.setData('text/plain', props.id);
            if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
            requestAnimationFrame(() => setDragging(props.id));
          }}
          onDragEnd={() => setDragging(null)}
          onClick={() => {
            update((d) => railPick(d, props.tabs.id, props.id));
            focusPanel(props.id);
          }}
          onAuxClick={(e) => {
            if (e.button === 1) update((d) => removePanel(d, props.id));
          }}
        >
          <Icon name={RAIL_ICON[p().type]} size={18} />
          <Show when={p().type === 'alerts' && unread() > 0}>
            <span class="al-badge">{unread()}</span>
          </Show>
        </button>
      )}
    </Show>
  );
}

function Tab(props: { id: string; tabs: TabsNode }) {
  const panel = () => doc.panels[props.id];
  return (
    <Show when={panel()}>
      {(p) => (
        <div
          class="tab"
          classList={{ active: props.tabs.active === props.id }}
          draggable={true}
          data-tip={`${panelTitle(p())} — drag onto another group, or its edge, to dock it there`}
          onDragStart={(e) => {
            e.dataTransfer?.setData('text/plain', props.id);
            if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
            // Changing the page during dragstart cancels the drag in Chromium.
            requestAnimationFrame(() => setDragging(props.id));
          }}
          onDragEnd={() => setDragging(null)}
          onClick={() => {
            if (props.tabs.active !== props.id) update((d) => activate(d, props.tabs.id, props.id));
            focusPanel(props.id);
          }}
          onAuxClick={(e) => {
            if (e.button === 1) update((d) => removePanel(d, props.id));
          }}
        >
          <LinkButton panel={p()} />
          <span class="label">{panelTitle(p())}</span>
          <Show when={p().type === 'alerts' && unread() > 0}>
            <span class="al-badge">{unread()}</span>
          </Show>
          <button
            class="close"
            data-tip="Close panel"
            onClick={(e) => {
              e.stopPropagation();
              update((d) => removePanel(d, props.id));
            }}
          >
            <Icon name="close" size={10} stroke={2.2} />
          </button>
        </div>
      )}
    </Show>
  );
}

/** Click to cycle through the link groups: panels in one group share a market. */
function LinkButton(props: { panel: Panel }) {
  const next = () => {
    const i = props.panel.link ? LINK_COLORS.indexOf(props.panel.link) : -1;
    return LINK_COLORS[i + 1] ?? null;
  };
  return (
    <button
      class="linkbtn"
      classList={{ linked: props.panel.link !== null }}
      style={props.panel.link ? { color: `var(--link-${props.panel.link})` } : undefined}
      data-tip={props.panel.link ? `Linked to the ${props.panel.link} group — click for the next group` : 'Not linked — click to join a group that shares one market'}
      onClick={(e) => {
        e.stopPropagation();
        setPanelLink(props.panel.id, next());
      }}
    >
      <Icon name="link" size={11} stroke={2.2} />
    </button>
  );
}

function PanelView(props: { panel: Panel }) {
  const p = props.panel;
  switch (p.type) {
    case 'chart':
      return <ChartPanel panel={p} />;
    case 'watchlist':
      return <WatchlistPanel panel={p} />;
    case 'values':
      return <ValuesPanel panel={p} />;
    case 'liquidations':
      return <LiquidationsPanel panel={p} />;
    case 'flow':
      return <FlowPanel panel={p} />;
    case 'signals':
      return <SignalsPanel panel={p} />;
    case 'alerts':
      return <AlertsPanel panel={p} />;
  }
}
