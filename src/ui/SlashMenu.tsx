import { BlockTemplate } from "../lib/slash";

/**
 * The list of blocks, drawn where the caret is.
 *
 * Every row shows the exact text it writes, in mono, on the right: the menu is the syntax lesson, not a replacement for
 * it. Rows are buttons so a phone can tap them; the arrows and Enter are handled by the editor's own keymap, and the
 * highlight here only follows the row that has it.
 */
export function SlashMenu({
  items,
  active,
  at,
  onPick,
  onHover,
}: {
  items: BlockTemplate[];
  active: number;
  /** Where the caret is on screen, so the list opens under it; null before the editor has laid out. */
  at: { top: number; left: number; bottom: number } | null;
  onPick: (block: BlockTemplate) => void;
  onHover: (index: number) => void;
}) {
  if (!items.length) return null;
  // Keep the list on screen: under the caret when there is room, above it when there is not, and never off the side.
  const width = 248;
  const height = Math.min(items.length * 40 + 12, 280);
  const view = typeof window === "undefined" ? { innerWidth: 1024, innerHeight: 768 } : window;
  const left = Math.max(8, Math.min(at?.left ?? 8, view.innerWidth - width - 12));
  const below = (at?.bottom ?? 0) + 6;
  const top = below + height < view.innerHeight ? below : Math.max(8, (at?.top ?? 0) - height - 6);
  return (
    <div className="slashmenu" role="listbox" aria-label="Insert a block" style={{ top, left, width }}>
      {items.map((b, i) => (
        <button
          key={b.id}
          type="button"
          role="option"
          aria-selected={i === active}
          className={`slashrow${i === active ? " on" : ""}`}
          // mousedown, not click: the editor must not lose the caret before the line is written
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(b);
          }}
          onMouseEnter={() => onHover(i)}
        >
          <span className="grow">{b.label}</span>
          <span className="mono small muted">{b.syntax.trim()}</span>
        </button>
      ))}
    </div>
  );
}
