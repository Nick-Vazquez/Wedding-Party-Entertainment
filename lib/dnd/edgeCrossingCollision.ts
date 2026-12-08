import type { CollisionDetection } from '@dnd-kit/core'

/**
 * Collision detection for a vertical sortable list whose rows differ in height.
 *
 * closestCenter (and closestCorners/rectIntersection) compare the dragged
 * row against each slot as a whole, so a tall row moved up by one short slot
 * still sits closest to its own slot and never reorders. That is exactly what
 * the KeyboardSensor's sortableKeyboardCoordinates does on ArrowUp/ArrowDown.
 *
 * Instead, a row is "passed" once the dragged row's leading edge crosses its
 * midpoint: its top edge for rows above, its bottom edge for rows below. The
 * new slot is the active slot shifted by the number of rows passed.
 */
export const edgeCrossingCollision: CollisionDetection = ({ active, collisionRect, droppableRects, droppableContainers }) => {
  const own = droppableRects.get(active.id)
  if (!own) return []
  const slots = droppableContainers
    .filter((c) => !c.disabled && droppableRects.has(c.id))
    .map((c) => ({ container: c, rect: droppableRects.get(c.id)! }))
    .sort((a, b) => a.rect.top - b.rect.top)
  const from = slots.findIndex((s) => s.container.id === active.id)
  if (from === -1) return []

  const top = collisionRect.top
  const bottom = collisionRect.top + collisionRect.height
  let shift = 0
  for (let i = from - 1; i >= 0 && top < mid(slots[i].rect); i--) shift--
  for (let i = from + 1; i < slots.length && bottom > mid(slots[i].rect); i++) shift++

  const target = slots[from + shift].container
  return [{ id: target.id, data: { droppableContainer: target, value: Math.abs(shift) } }]
}

function mid(rect: { top: number; height: number }) {
  return rect.top + rect.height / 2
}
