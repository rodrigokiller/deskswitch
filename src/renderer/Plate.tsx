import { useEffect, useRef, type ReactNode } from "react";
import { Mark, icons } from "./icons";

// A plate over the main window, as Sobre is: the app's own dialog. Esc, the close key or a click that starts and ends
// on the backdrop closes it.
export function Plate({ labelledBy, wide = false, onClose, children }: { labelledBy: string; wide?: boolean; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedBackdrop = useRef(false);
  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={wide ? "about-window wide" : "about-window"}
      aria-labelledby={labelledBy}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      // The sheet fills the dialog, so only the backdrop reports the dialog itself as the target.
      onPointerDown={(event) => (pressedBackdrop.current = event.target === event.currentTarget)}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget) onClose();
        pressedBackdrop.current = false;
      }}
    >
      <div className="about-sheet">{children}</div>
    </dialog>
  );
}

/** The top of a plate: the mark, the app's name with one line under it, and the close key. */
export function PlateTop({ id, line, close, onClose }: { id: string; line: string; close: string; onClose: () => void }) {
  return (
    <header className="about-top">
      <Mark />
      <div className="about-name">
        <h2 id={id}>DeskSwitch</h2>
        <span className="num">{line}</span>
      </div>
      <button className="icon-btn" type="button" aria-label={close} title={close} onClick={onClose}>
        {icons.close}
      </button>
    </header>
  );
}
