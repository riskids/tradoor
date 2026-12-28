import { createSignal, onMount } from 'solid-js';

/** The text of a text or a note whose anchor is already placed. Cancelling
 *  drops it — one nobody wrote is not a drawing. */
export function NoteInput(props: { title?: string; initial?: string; onSave(label: string): void; onClose(): void }) {
  const [text, setText] = createSignal(props.initial ?? '');
  let input!: HTMLTextAreaElement;
  onMount(() => {
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
  const save = () => {
    const label = text().trim();
    props.onClose();
    if (label) props.onSave(label);
  };
  return (
    <div class="backdrop" style={{ 'padding-top': '20vh' }} onPointerDown={() => props.onClose()}>
      <form
        class="dialog narrow"
        onPointerDown={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <header>
          <span class="title caps">{props.title ?? 'Note'}</span>
        </header>
        <textarea
          ref={input}
          class="dtext"
          rows={3}
          maxLength={500}
          aria-label={props.title ?? 'Note'}
          value={text()}
          onInput={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            // Enter saves, as it did; Shift+Enter starts a line, as on TradingView.
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
              e.preventDefault();
              save();
            }
            if (e.key !== 'Escape') return;
            e.preventDefault();
            e.stopPropagation();
            props.onClose();
          }}
          placeholder="what this bar is about…"
        />
        <footer>
          <span>↵ save · shift ↵ new line · esc cancel</span>
          <button class="btn" type="submit" disabled={text().trim() === ''}>
            Save
          </button>
        </footer>
      </form>
    </div>
  );
}
