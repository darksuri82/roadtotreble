import { useEffect } from 'react';

/**
 * v12.68.0: one keyboard / focus contract for every modal, mounted once at the app root.
 *
 * Modals here are `.modal-backdrop` overlays rendered in place (no portal). Instead of wiring focus
 * code into each of them, this watches the DOM for the top backdrop and:
 * - moves focus into a newly opened modal (unless something inside it already has focus),
 *   marks its panel `role="dialog"` / `aria-modal`, and gives focus back on close;
 * - keeps Tab / Shift+Tab inside the top modal;
 * - lets Escape fall back to the modal's own close button (`[data-modal-close]` or the
 *   `aria-label="닫기"` button) when no handler of the modal took the key. Modals without a close
 *   button (decisions that must be made) are left alone, and nothing fires when the press already
 *   changed that modal (an inner popover closing on Escape).
 */

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function zIndexOf(el: Element): number {
  const parsed = Number.parseInt(window.getComputedStyle(el).zIndex, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** The highest `.modal-backdrop` on screen (the later one wins a tie, as it paints on top). */
export function findTopModalBackdrop(root: ParentNode = document): HTMLElement | null {
  const all = Array.from(root.querySelectorAll<HTMLElement>('.modal-backdrop'));
  let top: HTMLElement | null = null;
  let topZ = Number.NEGATIVE_INFINITY;
  for (const el of all) {
    const z = zIndexOf(el);
    if (z >= topZ) {
      topZ = z;
      top = el;
    }
  }
  return top;
}

/** The close control Escape may press for a modal, if it has one. */
export function findModalCloseControl(backdrop: ParentNode): HTMLElement | null {
  return (
    backdrop.querySelector<HTMLElement>('[data-modal-close]:not([disabled])') ??
    backdrop.querySelector<HTMLElement>('button[aria-label="닫기"]:not([disabled])')
  );
}

function focusablesIn(el: ParentNode): HTMLElement[] {
  return Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => node.getClientRects().length > 0,
  );
}

export function useGlobalModalA11y(): void {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

    const stack: Array<{ backdrop: HTMLElement; restore: HTMLElement | null }> = [];
    let raf = 0;
    let escPressed: HTMLElement | null = null;
    let escChanged = false;

    const sync = () => {
      raf = 0;
      // closed modals: hand focus back to where it was before the top one opened
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].backdrop.isConnected) continue;
        const wasTop = i === stack.length - 1;
        const [entry] = stack.splice(i, 1);
        if (wasTop && entry.restore?.isConnected && !findTopModalBackdrop()?.contains(document.activeElement)) {
          entry.restore.focus({ preventScroll: true });
        }
      }
      const top = findTopModalBackdrop();
      if (!top || stack.some((e) => e.backdrop === top)) return;
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      stack.push({ backdrop: top, restore: active && !top.contains(active) ? active : null });
      const panel = top.querySelector<HTMLElement>('.modal-panel') ?? top;
      // the dialog role goes on the panel unless the backdrop already carries it
      if (!top.hasAttribute('role') && !panel.hasAttribute('role')) {
        panel.setAttribute('role', 'dialog');
        if (!panel.hasAttribute('aria-modal')) panel.setAttribute('aria-modal', 'true');
      }
      if (!top.contains(document.activeElement)) {
        if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
        panel.focus({ preventScroll: true });
      }
    };

    const observer = new MutationObserver((records) => {
      if (escPressed && records.some((r) => escPressed?.contains(r.target) || !escPressed?.isConnected)) {
        escChanged = true;
      }
      if (!raf) raf = window.requestAnimationFrame(sync);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    sync();

    const onKeyDown = (e: KeyboardEvent) => {
      const top = findTopModalBackdrop();
      if (!top) return;
      if (e.key === 'Tab') {
        const items = focusablesIn(top);
        if (items.length === 0) {
          e.preventDefault();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const current = document.activeElement;
        if (!top.contains(current)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && current === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && current === last) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      escPressed = top;
      escChanged = false;
      // after every other listener (and React's re-render) has had its turn
      window.setTimeout(() => {
        const pressed = escPressed;
        escPressed = null;
        if (!pressed || e.defaultPrevented || escChanged || !pressed.isConnected) return;
        if (findTopModalBackdrop() !== pressed) return;
        findModalCloseControl(pressed)?.click();
      }, 0);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      observer.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
