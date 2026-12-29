/**
 * A study's own dialog, as TradingView gives every indicator: its numbers
 * under Inputs, each line's colour, width and visibility under Style. A
 * study's parameters are its identity, so Ok swaps it for one with the new
 * ones when they changed; a line's style is kept live as it is set.
 */
import { createMemo, createResource, createSignal, For, onMount, Show } from 'solid-js';
import { studyCatalog } from '../engine/client';
import type { StudyDefinition, StudyMeta } from '../engine/protocol';
import { DURATIONS, playSound, SOUNDS } from '../lib/alert-sounds';
import { errorText } from '../lib/api';
import { Icon } from '../lib/icons';
import { MAX_MESSAGE, studyAlertKey, studyAlertOf, studyAlertValue, type StudyAlert } from '../lib/study-alerts';
import { ColorPicker } from './ColorPicker';

const WIDTHS = [1, 2, 3, 4];
/** A hidden band fill: fully transparent, so "off" needs no separate flag. */
const FILL_OFF = '#00000000';

/** `studyStyles` keyed by `{studyId}/{lineKey}`, valued `{color},{width},{hidden}`. */
function styleOf(styles: Record<string, string>, key: string): { color: string; width: number; hidden: boolean } {
  const [color, width, hidden] = (styles[key] ?? '').split(',');
  return { color: color || '', width: Number(width) || 1, hidden: hidden === '1' };
}

function withStyle(styles: Record<string, string>, key: string, next: { color: string; width: number; hidden: boolean }): Record<string, string> {
  return { ...styles, [key]: `${next.color},${next.width},${next.hidden ? 1 : 0}` };
}

/** A band fill's own key takes only a colour — `"{studyId}/{lineKey}.fill"`, `{color},,`. */
function fillOf(styles: Record<string, string>, key: string): { color: string; on: boolean } {
  const color = (styles[`${key}.fill`] ?? '').split(',')[0] ?? '';
  return { color, on: color !== FILL_OFF };
}

export function StudySettings(props: {
  study: StudyMeta;
  styles: Record<string, string>;
  onPreview(styles: Record<string, string>): void;
  onApply(newId: string, styles: Record<string, string>): void;
  onCancel(): void;
}) {
  const kind = () => props.study.id.split(':')[0]!;
  const [defs] = createResource(() => studyCatalog());
  const def = (): StudyDefinition | undefined => (defs.state === 'ready' ? defs()!.find((d) => d.kind === kind()) : undefined);
  const [values, setValues] = createSignal<number[]>(props.study.id.split(':').slice(1).map(Number));
  const [tab, setTab] = createSignal<'inputs' | 'style'>('inputs');
  const [styles, setStyles] = createSignal(props.styles);

  const clamp = (d: StudyDefinition, i: number): number => Math.round(Math.min(d.params[i]!.max, Math.max(d.params[i]!.min, values()[i] ?? d.params[i]!.default)));
  const newId = (): string => {
    const d = def();
    return d ? [d.kind, ...d.params.map((_, i) => clamp(d, i))].join(':') : props.study.id;
  };

  const setStyle = (lineId: string, patch: Partial<{ color: string; width: number; hidden: boolean }>) => {
    const key = `${props.study.id}/${lineId.split(':').pop()}`;
    const next = withStyle(styles(), key, { ...styleOf(styles(), key), ...patch });
    setStyles(next);
    props.onPreview(next);
  };

  /** `on`: keep the colour given (or drop the key, for the default); off: remember nothing was asked for. */
  const setFill = (lineId: string, patch: { on?: boolean; color?: string }) => {
    const key = `${props.study.id}/${lineId.split(':').pop()}.fill`;
    const next = { ...styles() };
    if (patch.color !== undefined) next[key] = `${patch.color},,`;
    else if (patch.on === false) next[key] = `${FILL_OFF},,`;
    else delete next[key];
    setStyles(next);
    props.onPreview(next);
  };

  /** A line's alert has its own key, absent while off; see lib/study-alerts. */
  const setAlert = (lineId: string, alert: StudyAlert | null) => {
    const key = studyAlertKey(props.study.id, lineId);
    const next = { ...styles() };
    if (alert) next[key] = studyAlertValue(alert);
    else delete next[key];
    setStyles(next);
    props.onPreview(next);
  };

  let panel!: HTMLDivElement;
  onMount(() => queueMicrotask(() => panel.focus()));

  const ok = () => props.onApply(newId(), styles());

  return (
    <div
      ref={panel}
      class="dsettings study"
      tabIndex={-1}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') props.onCancel();
        else if (e.key === 'Enter') ok();
      }}
    >
      <header>
        <span class="title">{props.study.label}</span>
        <span class="spacer" />
        <button class="x" data-tip="Cancel (esc)" onClick={() => props.onCancel()}>
          ✕
        </button>
      </header>
      <nav class="dtabs">
        <button classList={{ on: tab() === 'inputs' }} onClick={() => setTab('inputs')}>
          Inputs
        </button>
        <button classList={{ on: tab() === 'style' }} onClick={() => setTab('style')}>
          Style
        </button>
      </nav>
      <div class="dbody">
        <Show when={tab() === 'inputs'}>
          <Show when={def()} fallback={<p class="dnote">{defs.loading ? 'Loading…' : defs.state === 'errored' ? errorText(defs.error) : 'This study has no inputs.'}</p>}>
            {(d) => (
              <For each={d().params} fallback={<p class="dnote">This study has no inputs.</p>}>
                {(p, i) => (
                  <div class="drow">
                    <label class="dlabel" for={`study-input-${i()}`}>
                      {p.name}
                    </label>
                    <div class="dctl">
                      <input
                        id={`study-input-${i()}`}
                        class="dinput num"
                        type="number"
                        min={p.min}
                        max={p.max}
                        value={clamp(d(), i())}
                        onChange={(e) => {
                          const next = [...values()];
                          next[i()] = Number(e.currentTarget.value);
                          setValues(next);
                        }}
                      />
                    </div>
                  </div>
                )}
              </For>
            )}
          </Show>
        </Show>
        <Show when={tab() === 'style'}>
          <For each={props.study.lines} fallback={<p class="dnote">This study draws no line of its own.</p>}>
            {(line) => {
              const lineKey = line.id.split(':').pop()!;
              const key = `${props.study.id}/${lineKey}`;
              const s = () => styleOf(styles(), key);
              const f = () => fillOf(styles(), key);
              const alert = createMemo(() => studyAlertOf(styles()[`${key}.alert`]));
              const armed = () => !!alert();
              const patch = (p: StudyAlert) => setAlert(line.id, { ...alert(), ...p });
              return (
                <>
                  <div class="drow">
                    <input type="checkbox" aria-label={`Show ${line.label}`} checked={!s().hidden} onChange={(e) => setStyle(line.id, { hidden: !e.currentTarget.checked })} />
                    <span class="dlabel">{line.label}</span>
                    <div class="dctl">
                      <ColorPicker value={s().color || line.color} fallback={line.color} title={`${line.label} colour`} onChange={(color) => setStyle(line.id, { color })} />
                      <select class="dinput narrow" aria-label={`${line.label} width`} value={String(s().width)} onChange={(e) => setStyle(line.id, { width: Number(e.currentTarget.value) })}>
                        <For each={WIDTHS}>{(w) => <option value={w}>{w}px</option>}</For>
                      </select>
                      <Show when={kind() === 'volcandle'}>
                        <button
                          type="button"
                          class="dbell"
                          classList={{ on: armed() }}
                          aria-pressed={armed()}
                          data-tip={`Alert when a bar closes at ${line.label}`}
                          onClick={() => {
                            const on = !armed();
                            setAlert(line.id, on ? {} : null);
                            // Asked on the click that makes an alert, as a price alert's is: the browser allows asking only then.
                            if (on && typeof Notification !== 'undefined' && Notification.permission === 'default') void Notification.requestPermission().catch(() => {});
                          }}
                        >
                          <Icon name="alarm" size={14} />
                        </button>
                      </Show>
                    </div>
                  </div>
                  {/* What a price alert's form asks, for the alert of this level. */}
                  <Show when={alert()}>
                    {(a) => (
                      <div class="dalert" role="group" aria-label={`${line.label} alert`}>
                        <label class="drow">
                          <span class="dlabel">Message</span>
                          <span class="dctl">
                            <input class="dinput" placeholder="Optional" maxLength={MAX_MESSAGE} value={a().message ?? ''} onInput={(e) => patch({ message: e.currentTarget.value })} />
                          </span>
                        </label>
                        <label class="drow">
                          <span class="dlabel">Sound</span>
                          <span class="dctl">
                            <select class="dinput" aria-label={`${line.label} alert sound`} value={a().sound ?? SOUNDS[0]!.id} onChange={(e) => (patch({ sound: e.currentTarget.value }), playSound(e.currentTarget.value))}>
                              <option value="none">None</option>
                              <For each={SOUNDS}>{(s) => <option value={s.id}>{s.label}</option>}</For>
                            </select>
                            <button type="button" class="dbtn icon" disabled={a().sound === 'none'} data-tip="Play the sound" aria-label="Play the sound" onClick={() => playSound(a().sound)}>
                              ▶
                            </button>
                          </span>
                        </label>
                        <label class="drow">
                          <span class="dlabel">Play for</span>
                          <span class="dctl">
                            <select class="dinput" disabled={a().sound === 'none'} value={a().soundSecs ?? 0} onChange={(e) => patch({ soundSecs: Number(e.currentTarget.value) })}>
                              <For each={DURATIONS}>{([secs, label]) => <option value={secs}>{label}</option>}</For>
                            </select>
                          </span>
                        </label>
                        <div class="drow" role="group" aria-label={`${line.label} alert notifications`}>
                          <span class="dlabel">Notify</span>
                          <span class="dctl">
                            <label class="dcheck" data-tip="A notice in the corner of the page">
                              <input type="checkbox" checked={a().popup !== false} onChange={(e) => patch({ popup: e.currentTarget.checked })} />
                              Pop-up
                            </label>
                            <label class="dcheck" data-tip="A notification from the system when this tab is out of sight. The browser asks for permission once.">
                              <input type="checkbox" checked={a().push !== false} onChange={(e) => patch({ push: e.currentTarget.checked })} />
                              Push notification
                            </label>
                          </span>
                        </div>
                      </div>
                    )}
                  </Show>
                  <Show when={line.fill}>
                    <div class="drow">
                      <input type="checkbox" aria-label={`Band fill ${line.label}`} checked={f().on} onChange={(e) => setFill(line.id, { on: e.currentTarget.checked })} />
                      <span class="dlabel">Band fill {line.label}</span>
                      <div class="dctl">
                        <ColorPicker value={f().color || `${line.color}1a`} fallback={`${line.color}1a`} title={`Band fill ${line.label}`} onChange={(color) => setFill(line.id, { color })} />
                      </div>
                    </div>
                  </Show>
                </>
              );
            }}
          </For>
        </Show>
      </div>
      <footer>
        <span class="spacer" />
        <button class="dbtn" onClick={() => props.onCancel()}>
          Cancel
        </button>
        <button class="dbtn primary" onClick={ok}>
          Ok
        </button>
      </footer>
    </div>
  );
}
