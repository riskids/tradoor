/**
 * A study line's alert — Volume Candle's "a bar closed at this level" — told
 * as a price alert is: with its own message, sound and notifications. It is
 * kept in the chart's `studyStyles` under `"{studyId}/{lineKey}.alert"`: absent
 * while off, `1` while on as every one was before it could choose, else the
 * JSON of what was chosen. The module loads with the study's dialog; the chart
 * reads the stored value itself when such an alert fires.
 */
import type { AlertNotify } from './api';

/** A price alert's notifications and its message. Telegram is left out: the server sends that, and it watches no bars. */
export interface StudyAlert extends Omit<AlertNotify, 'telegram'> {
  message?: string;
}

/** As a price alert's. */
export const MAX_MESSAGE = 280;

export const studyAlertKey = (studyId: string, lineId: string): string => `${studyId}/${lineId.split(':').pop()}.alert`;

/** Only what an alert may hold, and nothing that is the default anyway: a layout is stored, and may be anyone's. */
function clean(o: Record<string, unknown>): StudyAlert {
  const a: StudyAlert = {};
  // Control characters are written as six in JSON each, and would carry the value past what a stored layout keeps.
  // deno-lint-ignore no-control-regex
  const message = typeof o.message === 'string' ? o.message.replace(/[\u0000-\u001f]/g, ' ').slice(0, MAX_MESSAGE) : '';
  if (message.trim()) a.message = message;
  if (typeof o.sound === 'string' && o.sound.length <= 24) a.sound = o.sound;
  // A minute at the most, as the server holds a price alert to: every second is notes queued.
  if (typeof o.soundSecs === 'number' && o.soundSecs > 0 && o.soundSecs <= 60) a.soundSecs = o.soundSecs;
  if (o.popup === false) a.popup = false;
  if (o.push === false) a.push = false;
  return a;
}

/** The alert a stored value holds: null for none, the defaults for `1` or anything unreadable. */
export function studyAlertOf(raw: string | undefined): StudyAlert | null {
  if (raw === undefined) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    // Not JSON: on, and told as it was before.
  }
  return clean(v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
}

/** The value stored for an alert that is on: what the chart parses and hands to `tell` of lib/alerts when a bar closes there. */
export function studyAlertValue(a: StudyAlert): string {
  const text = JSON.stringify(clean({ ...a }));
  return text === '{}' ? '1' : text;
}
