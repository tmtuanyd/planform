# 3. Wall meshes are built directly, without boolean geometry

**Status:** accepted

## Context

Doors and windows must be real holes, corners must join cleanly, and walls have to follow the pointer during a drag. Each room paints its own side of a wall.

## Options

1. **Constructive solid geometry (CSG)**: build a box and subtract the openings, with a library such as three-bvh-csg. Handles any shape. It costs more per wall, adds a download, and adjoining faces need care.
2. **Extrude an outline with holes.** Three.js can do this. Corners cut at an angle, and a colour for each side, then need work after the fact.
3. **Split the wall into columns** at the edges of its openings and build the faces directly.

## Decision

Option 3, in `src/geometry/wallMesh.ts`. Between two openings the wall is a full-height column. At an opening it is a piece below the sill and a piece above the head. Each face is tagged as left, right, top or reveal, so it can be painted by room.

`WallMesher` keeps the triangles of each wall and rebuilds only the walls that changed.

## Costs

- Only rectangular openings in straight walls.
- Everything is merged into one geometry, so a click has to be mapped back to its wall. `wallAtFace` does that with a binary search.
- A changed wall still means uploading the merged buffers again.

## Revisit when

Arched openings, sloped wall tops or niches are needed.
