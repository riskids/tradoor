/** The strip over the chart while a drawing is selected: its colour and width
 *  at hand, its settings, and delete. */
import { For, onCleanup, Show } from 'solid-js';
import type { Drawing } from '../lib/api';
import { KIND_NAMES, rememberStyle } from '../lib/drawing-options';
import { defaultStyle, type Style } from '../lib/drawing-style';
import { Icon } from '../lib/icons';
import { ColorField } from './ColorField';

export function DrawingToolbar(props: { drawing: Drawing; onRestyle(patch: Style): void; onSettings(): void; onDelete(): void }) {
  const d = () => props.drawing;
  const restyle = (patch: Style) => {
    rememberStyle(d().kind, d().style, patch);
    props.onRestyle(patch);
  };
  return (
    <div class="dtoolbar" onPointerDown={(e) => e.stopPropagation()} onDblClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      <span class="name">{d().style.pin ? 'Note' : (KIND_NAMES[d().kind] ?? d().kind)}</span>
      <Show when={!['long', 'short', 'text', 'measure'].includes(d().kind)}>
        <ColorField value={String(d().style.color ?? defaultStyle(d().kind).color ?? '#2962ff')} onChange={(v) => restyle({ color: v })} title="Line colour" />
        <select class="dinput narrow" data-tip="Thickness" value={String(d().style.width ?? defaultStyle(d().kind).width ?? 1.5)} onChange={(e) => restyle({ width: Number(e.currentTarget.value) })}>
          <For each={[1, 1.5, 2, 3, 4]}>{(w) => <option value={w}>{w}px</option>}</For>
        </select>
      </Show>
      <button data-tip="Settings (double-click the drawing)" disabled={d().id < 0} onClick={() => props.onSettings()}>
        <Icon name="settings" size={13} />
      </button>
      <button class="del" data-tip="Delete (Delete)" onClick={() => props.onDelete()}>
        <Icon name="trash" size={13} />
      </button>
    </div>
  );
}

/** A trendline's text, typed on the line itself as on TradingView: "Add text"
 *  at its middle while the pointer is on the line, and on a click a box there
 *  — over where the engine paints the text, in its font and size
 *  (drawings::paint). `size`: the chart's label size, when the line has none. */
export function LineText(props: { drawing: Drawing; x: number; y: number; size: number; typing: boolean; onType(): void; onCommit(text: string): void; onCancel(): void }) {
  const d = () => props.drawing;
  const look = () => ({ left: `${props.x}px`, top: `${props.y - 1}px`, 'font-size': `${Number(d().style.textSize) || props.size}px` });
  return (
    <Show
      when={props.typing}
      fallback={
        <button
          class="line-text"
          classList={{ add: !d().label }}
          style={look()}
          aria-label={d().label ? 'Edit the text' : 'Add text'}
          onPointerDown={(e) => e.stopPropagation()}
          // The chart hears nothing of the pointer here, so the line it was on stays the one hovered.
          onPointerMove={(e) => e.stopPropagation()}
          onDblClick={(e) => e.stopPropagation()}
          onClick={() => props.onType()}
        >
          {d().label ?? '+ Add text'}
        </button>
      }
    >
      {/* ponytail: one line, as the engine paints it, in a box that stays where it opened; a textarea that follows the line once lines of text are wanted. */}
      <input
        ref={(el) => {
          queueMicrotask(() => {
            el.focus();
            el.select();
          });
          // The line is about to move from under its text: what was typed is saved first.
          const done = () => el.blur();
          addEventListener('wheel', done, true);
          onCleanup(() => removeEventListener('wheel', done, true));
        }}
        class="line-text"
        // Never narrower than the text it stands over.
        style={{ ...look(), color: String(d().style.textColor ?? d().style.color ?? ''), 'min-width': `${Math.max(8, (d().label ?? '').length) + 1}ch` }}
        maxLength={500}
        placeholder="Add text"
        aria-label="Text on the line"
        value={d().label ?? ''}
        onPointerDown={(e) => e.stopPropagation()}
        onDblClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.isComposing) e.currentTarget.blur();
          else if (e.key === 'Escape') props.onCancel();
        }}
        onBlur={(e) => props.onCommit(e.currentTarget.value)}
      />
    </Show>
  );
}
