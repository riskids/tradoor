/** Page-wide UI state that is not part of the saved workspace. */
import { createSignal } from 'solid-js';
import type { MagnetMode } from '../engine/protocol';
import { readPref, writePref } from '../lib/prefs';

export type LayoutNameMode = 'create' | 'copy' | 'rename';

export type Overlay =
  | { kind: 'symbol'; panelId: string | null; initial: string; /** Where in a watchlist to add it. */ at?: number }
  | { kind: 'indicators'; panelId: string }
  | { kind: 'tpoSettings'; panelId: string }
  | { kind: 'chartSettings'; panelId: string }
  | { kind: 'palette' }
  | { kind: 'settings' }
  | { kind: 'help' }
  | { kind: 'referrals' }
  /** Open a layout: the list of saved ones. */
  | { kind: 'layouts' }
  /** Ask for a layout's name: a new one, a copy of this one, or this one's own. */
  | { kind: 'layoutName'; mode: LayoutNameMode }
  | { kind: 'note'; title?: string; initial?: string; save(label: string): void };

export const [overlay, setOverlay] = createSignal<Overlay | null>(null);
export const closeOverlay = (): void => void setOverlay(null);

/** What the keyboard and the command palette can ask of a mounted chart. */
export interface ChartController {
  key(key: string): Promise<boolean>;
  /** Arm a drawing tool, or disarm it when it is the one armed. */
  tool(kind: string): void;
  resetView(): void;
  showRange(days: number | null): void;
  /** Undo or redo the last drawing change; false when there was none. */
  undo(): boolean;
  redo(): boolean;
  /** Copy a picture of the chart, or save the file instead. */
  capture(save: boolean): void;
}

export const chartControllers = new Map<string, ChartController>();

/** Up and Down in a panel with a list of its own to walk, by the panel's id: true when it took the key. */
export const panelSteps = new Map<string, (step: number) => boolean>();

/** Alt + the key arms a drawing tool on the chart in use, as on TradingView.
 *  By `KeyboardEvent.code`: on a Mac, Alt changes the letter `key` reports. */
export const TOOL_KEYS: Record<string, string> = {
  KeyT: 'trendline',
  KeyH: 'horizontal',
  KeyX: 'cross',
  KeyJ: 'ray',
  KeyR: 'rect',
  KeyC: 'channel',
  KeyF: 'fib',
  KeyN: 'text',
  KeyM: 'measure',
  KeyL: 'long',
  KeyS: 'short',
  KeyB: 'brush',
  KeyP: 'path',
  KeyV: 'vrvp',
};
/** A phone, where the workspace is one chart and a menu (Layout's MobileShell).
 *  Set by the layout, read by the chart, whose toolbar carries the button. */
export const [mobile, setMobile] = createSignal(false);
/** Whether that menu is open. */
export const [mobileMenu, setMobileMenu] = createSignal(false);
/** Whether the trading journal covers the workspace. */
export const [journalOpen, setJournalOpen] = createSignal(false);
/** The training view over the workspace, and the id its chart goes by. */
export const [trainingOpen, setTrainingOpen] = createSignal(false);
export const TRAINING_CHART = 'training-chart';
/** The workspace is under one of them: unseen, its charts stop drawing and its panels are not laid out. */
export const covered = (): boolean => journalOpen() || trainingOpen();

/** Alt + this key turns the magnet on and off. */
export const MAGNET_KEY = 'KeyG';
/** Alt + this key copies a picture of the chart; with shift, saves the file. */
export const CAPTURE_KEY = 'KeyK';

/** The drawing magnet, as on TradingView: on or off, and weak or strong when on.
 *  One setting for every chart, remembered by this browser. */
const storedMagnet = readPref('magnet');
const [magnetOn, setMagnetOn] = createSignal(storedMagnet === 'weak' || storedMagnet === 'strong');
/** How hard it pulls when on: the one last picked, kept while it is off. */
export const [magnetMode, setMagnetMode] = createSignal<Exclude<MagnetMode, 'off'>>((readPref('magnetMode') ?? storedMagnet) === 'strong' ? 'strong' : 'weak');
/** Ctrl or ⌘ held: the magnet is the other way round for as long as it is. */
export const [magnetHeld, setMagnetHeld] = createSignal(false);
/** What pulls anchors now. */
export const magnet = (): MagnetMode => (magnetOn() !== magnetHeld() ? magnetMode() : 'off');
export function setMagnet(mode: MagnetMode): void {
  setMagnetOn(mode !== 'off');
  if (mode !== 'off') setMagnetMode(mode);
  writePref('magnet', mode);
  writePref('magnetMode', magnetMode());
}
export const toggleMagnet = (): void => setMagnet(magnetOn() ? 'off' : magnetMode());

/** A pattern the Signal panel opened, drawn on the charts of its market until
 *  it is closed or kept (ChartPanel). Shown, not saved. */
export interface ShownPattern {
  market: string;
  side: 'bear' | 'bull';
  drives: { at: number; price: number }[];
  score: number;
  divergence: boolean;
  /** At the line: the third drive is price reaching it now, not yet a closed bar. */
  stage?: 'line';
  /** The trade, from the bar it was entered on: take-profits and the stop. */
  levels?: { tp: number[]; sl: number };
  enteredAt?: number;
  /** The length of bar it was found on, which the chart frames it at; four hours where not said. */
  timeframe?: string;
  /** The limit entry, from the bar it was set on to the end of its two days. */
  limit?: { price: number; from: number; until: number };
}
export const [shownPattern, setShownPattern] = createSignal<ShownPattern | null>(null);

/** The panel whose tab is being dragged, while it is. */
export const [dragging, setDragging] = createSignal<string | null>(null);

/** A bare-letter shortcut must never fire while someone is typing. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
}
