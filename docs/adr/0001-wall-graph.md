# 1. Walls are a graph of shared corners

**Status:** accepted

## Context

Dragging a corner must move every wall that meets there. Rooms must be found without the user marking them, and areas must be right to the wall surface.

## Options

1. **Independent wall segments.** Simple to draw and store. Connections have to be guessed again from coordinates at every edit.
2. **Rooms as polygons, walls drawn around them.** Areas are trivial. A shared wall then belongs to two rooms that can disagree, and a wall that closes nothing has no place to live.
3. **A planar graph.** Corners are records, and walls refer to two of them.

## Decision

Option 3, with one rule: walls meet only at shared corners. `planarise` in `src/plan/graphEdits.ts` restores it after every structural edit, by merging near corners and splitting walls that cross or touch.

Joins, rooms and areas are all derived from the graph.

## Costs

- Every structural command pays for restoring the rule, even one that cannot break it.
- Tolerances are delicate. With the same distance for "touches a wall" and "is the same corner", two corners could each split the other's wall for ever. A random test found this. The contact distance (1 mm) is now smaller than the merge distance (2 mm), so each split leaves shorter walls and the loop ends.
- Deleting a partition has to join the wall it had split.

## Revisit when

Curved walls or several storeys are needed. An arc needs its own intersection and join code, and storeys need a graph each with links between them.
