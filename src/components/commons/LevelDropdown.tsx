import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import { LEVELS, levelLabel } from "@/lib/levels";

/**
 * Compact Level chooser (phones, narrow docks and the compact rail): the same tactile field as before,
 * opening a two-column listbox of the ten Levels instead of ten overflowing tabs.
 * Button + listbox pattern (aria-haspopup / aria-activedescendant) with full keyboard support.
 */
export function LevelDropdown({ idPrefix, level, onChoose, labelId, label, closed }: {
  idPrefix: string;
  level: number;
  onChoose: (level: number) => void;
  /** Id of an existing visible label (e.g. the dock heading); otherwise `label` is rendered. */
  labelId?: string;
  label?: string;
  /** Force-close (e.g. when the compact bar hides). */
  closed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(level);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const ownLabelId = `${idPrefix}-label`;
  const labelledBy = labelId ?? ownLabelId;
  const listId = `${idPrefix}-list`;
  const optionId = (n: number) => `${idPrefix}-opt-${n}`;

  useEffect(() => { if (closed) setOpen(false); }, [closed]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const openList = (start = level) => {
    setActive(start);
    setOpen(true);
    requestAnimationFrame(() => {
      listRef.current?.focus({ preventScroll: true });
      document.getElementById(optionId(start))?.scrollIntoView({ block: "nearest" });
    });
  };
  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
  };
  const choose = (n: number) => { onChoose(n); close(true); };
  const step = (from: number, delta: number) => Math.min(LEVELS.length, Math.max(1, from + delta));

  const onButtonKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openList(event.key === "ArrowDown" ? level : step(level, -1));
    }
  };
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    let next = active;
    switch (event.key) {
      case "ArrowDown": case "ArrowRight": next = step(active, 1); break;
      case "ArrowUp": case "ArrowLeft": next = step(active, -1); break;
      case "Home": next = LEVELS[0]!; break;
      case "End": next = LEVELS[LEVELS.length - 1]!; break;
      case "Enter": case " ": event.preventDefault(); choose(active); return;
      case "Escape": event.preventDefault(); close(true); return;
      case "Tab": setOpen(false); return;
      default: return;
    }
    event.preventDefault();
    setActive(next);
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  };

  return <div ref={rootRef} className={`commons-age-select${open ? " is-open" : ""}`}>
    {!labelId && <span id={ownLabelId} className="commons-age-select-label">{label ?? "Choose your level"}</span>}
    <button
      ref={buttonRef}
      id={`${idPrefix}-button`}
      type="button"
      className="commons-age-select-field"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listId}
      aria-labelledby={`${labelledBy} ${idPrefix}-button`}
      onClick={() => (open ? close(false) : openList())}
      onKeyDown={onButtonKey}
    >
      <span className="commons-age-select-value">{levelLabel(level)}</span>
      <span className="commons-age-select-chevron" aria-hidden="true"><ChevronDown /></span>
    </button>
    <ul
      ref={listRef}
      id={listId}
      role="listbox"
      tabIndex={-1}
      aria-labelledby={labelledBy}
      aria-activedescendant={open ? optionId(active) : undefined}
      className="commons-age-select-list commons-level-list"
      hidden={!open}
      onKeyDown={onListKey}
      onBlur={(event) => { if (!rootRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false); }}
    >
      {LEVELS.map((n) => <li
        key={n}
        id={optionId(n)}
        role="option"
        aria-selected={level === n}
        className={`commons-age-option${active === n ? " is-active" : ""}`}
        onPointerMove={() => setActive(n)}
        onClick={() => choose(n)}
      >{level === n ? <Check aria-hidden="true" /> : <span className="commons-age-option-dot" aria-hidden="true" />}{levelLabel(n)}</li>)}
    </ul>
  </div>;
}
