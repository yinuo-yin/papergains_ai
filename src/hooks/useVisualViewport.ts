import { useEffect, type RefObject } from 'react';

/** Tells a full-screen layer how much is visible, so its buttons stay above the iPhone keyboard. */
export function useVisualViewport(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    function fit() {
      ref.current?.style.setProperty('--view-height', `${view!.height}px`);
      ref.current?.style.setProperty('--view-top', `${view!.offsetTop}px`);
    }
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, [ref]);
}
