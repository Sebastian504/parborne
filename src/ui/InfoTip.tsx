/** A small (i) with a text that would crowd the line it belongs to */
import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';

export function InfoTip(props: { label: string; children: ComponentChildren }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span class={open ? 'info-tip open' : 'info-tip'}>
      {/* a tap has no hover, and not every browser focuses a tapped button */}
      <button
        type="button"
        aria-label={props.label}
        aria-describedby={id}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
      >
        i
      </button>
      <span role="tooltip" id={id}>
        {props.children}
      </span>
    </span>
  );
}
