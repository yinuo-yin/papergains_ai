import { useState } from 'react';
import type { BoardDragItem, BoardZone } from '../engine/watch';

export interface BoardDrag {
  item: BoardDragItem;
  x: number;
  y: number;
  over: BoardZone | null;   // only a zone that accepts the item
}

const START_DISTANCE = 6;

/**
 * Drags a ticker onto a `[data-zone]` element with the mouse. Pointer events instead of browser
 * drag and drop, so rows and board cards share one drag. Touch keeps scrolling; it uses the Decision menu.
 */
export function useBoardDrag(canDrop: (item: BoardDragItem, zone: BoardZone) => boolean, onDrop: (item: BoardDragItem, zone: BoardZone) => void) {
  const [drag, setDrag] = useState<BoardDrag | null>(null);

  function start(e: React.PointerEvent, item: BoardDragItem) {
    if (e.button !== 0 || e.pointerType !== 'mouse' || (e.target as Element).closest('button, select, input, a')) return;
    const from = { x: e.clientX, y: e.clientY };
    let current: BoardDrag | null = null;

    function move(ev: PointerEvent) {
      if (!current && Math.hypot(ev.clientX - from.x, ev.clientY - from.y) < START_DISTANCE) return;
      const zone = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>('[data-zone]')?.dataset.zone as BoardZone | undefined;
      current = { item, x: ev.clientX, y: ev.clientY, over: zone && canDrop(item, zone) ? zone : null };
      setDrag(current);
    }
    function stop() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', drop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', cancel);
      setDrag(null);
    }
    function drop() {
      if (current?.over) onDrop(item, current.over);
      stop();
    }
    function cancel(ev: KeyboardEvent) { if (ev.key === 'Escape') stop(); }

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', drop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', cancel);
  }

  return { drag, start };
}
