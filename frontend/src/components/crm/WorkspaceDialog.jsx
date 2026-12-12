import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

export function WorkspaceDialog({ label, className, onDismiss, dismissOutside = false, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return createPortal(
    <dialog ref={ref} aria-label={label} className={className}
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onClick={(event) => {
        if (!dismissOutside || event.target !== ref.current) return;
        const rect = ref.current.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX >= rect.right ||
            event.clientY < rect.top || event.clientY >= rect.bottom) onDismiss();
      }}>
      {children}
    </dialog>,
    document.body
  );
}
