import { describe, expect, it } from 'vitest'
import type { ClientRect, DroppableContainer } from '@dnd-kit/core'
import { edgeCrossingCollision } from './edgeCrossingCollision'

// Rows a (62px), b (62px), tall (387px), c (62px), 8px gaps.
const layout: [string, number, number][] = [
  ['a', 0, 62],
  ['b', 70, 62],
  ['tall', 140, 387],
  ['c', 535, 62],
]

function rect(top: number, height: number): ClientRect {
  return { top, height, left: 0, width: 300, right: 300, bottom: top + height }
}

function detect(activeId: string, dy: number) {
  const droppableRects = new Map(layout.map(([id, top, h]) => [id, rect(top, h)]))
  const droppableContainers = layout.map(([id]) => ({ id, disabled: false }) as unknown as DroppableContainer)
  const own = droppableRects.get(activeId)!
  const collisions = edgeCrossingCollision({
    active: { id: activeId } as never,
    collisionRect: rect(own.top + dy, own.height),
    droppableRects,
    droppableContainers,
    pointerCoordinates: null,
  })
  return collisions[0]?.id
}

describe('edgeCrossingCollision', () => {
  it('stays on its own slot when not moved', () => {
    expect(detect('tall', 0)).toBe('tall')
  })

  it('moves a tall row up one short slot (what ArrowUp does)', () => {
    expect(detect('tall', -70)).toBe('b')
  })

  it('moves a tall row down past a short one once its bottom edge crosses the midpoint', () => {
    expect(detect('tall', 30)).toBe('tall')
    expect(detect('tall', 70)).toBe('c')
  })

  it('moves past several rows', () => {
    expect(detect('tall', -140)).toBe('a')
    expect(detect('c', -500)).toBe('b')
    expect(detect('c', -510)).toBe('a')
  })

  it('moves a short row below a tall one only past the tall midpoint', () => {
    expect(detect('b', 100)).toBe('b')
    expect(detect('b', 300)).toBe('tall')
  })
})
