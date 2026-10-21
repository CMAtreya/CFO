/**
 * MyCFO V10.0 Pointer & Magnetic Coordinates Tracker
 */

export interface PointerCoords {
  x: number;
  y: number;
  ndcX: number;
  ndcY: number;
}

export function initPointerTracker(
  onPointerMove: (coords: PointerCoords) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handlePointerMove = (e: PointerEvent) => {
    const ndcX = (e.clientX / window.innerWidth) * 2 - 1;
    const ndcY = -(e.clientY / window.innerHeight) * 2 + 1;
    onPointerMove({
      x: e.clientX,
      y: e.clientY,
      ndcX,
      ndcY,
    });
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  return () => window.removeEventListener('pointermove', handlePointerMove);
}
