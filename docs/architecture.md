# Architecture

Planform is a static site. Everything happens in the browser, and the only outside data it reads is a project file or a share link.

## Components

```mermaid
flowchart TB
  subgraph ui["Interface (React)"]
    panels["ui/ · header, tools, inspector, phone layout"]
    canvas["plan2d/ · SVG plan and pointer gestures"]
    model["view3d/ · 3D model and walk mode"]
  end

  subgraph state["State"]
    store["store/editor.ts · history, preview, selection, view"]
    persistence["store/persistence.ts · autosave"]
    share["store/shareLink.ts"]
  end

  subgraph document["Document (pure TypeScript)"]
    commands["plan/commands.ts · applyCommand"]
    settle["plan/settle.ts · restores the plan's rules"]
    structure["plan/structure.ts · walls, corners and rooms, cached"]
    file["plan/projectFile.ts · validate and migrate"]
  end

  geometry["geometry/ · joins, rooms, snapping, wall meshes, collision"]
  exports["exports/ · SVG sheet and GLB"]

  panels -- commands --> store
  canvas -- commands --> store
  model -- commands --> store
  store --> commands --> settle --> structure --> geometry
  store -- plan --> panels & canvas & model & exports
  canvas & model & exports --> structure
  model --> geometry
  persistence & share --> file --> settle
  persistence --> store
```

| Folder | Holds | May import |
| --- | --- | --- |
| `src/geometry` | Vectors, polygons and the algorithms on them. Knows corners and walls, not doors or sofas. | Nothing else in the app |
| `src/plan` | The document: schema, commands, history, file format | `geometry`, `catalogue`. Never React, Three.js or Zustand |
| `src/catalogue` | Furniture sizes, finishes, plan symbols | Data only |
| `src/store` | The running editor: one Zustand store, autosave, links | `plan` |
| `src/plan2d`, `src/view3d`, `src/ui` | The views | Everything above |

ESLint enforces the rules for `geometry` and `plan` (`eslint.config.js`).

## The plan

A plan is a set of tables keyed by id: corners (`nodes`), `walls`, `openings`, `rooms` and `items`. Lengths are millimetres, x to the right and y down the page. The 3D view maps that to metres on the floor.

A wall stores the ids of its two corners, and an opening stores its wall and its distance along it. Nothing derived is stored except room records, which exist because a person gives a room its name and floor.

Plans are immutable. A command copies only the tables it changes and keeps every untouched record, so `===` tells each view what it has to redraw.

## From a drag to the screen

1. A pointer move in the plan becomes a command, for example `moveCorners`. While the button is down it goes to `setPreview`, which applies it to the last committed plan. Each move therefore starts from the same place, and errors do not add up.
2. `applyCommand` makes a draft and applies the change. `settle` then restores the rules every plan must meet:
   - `planarise`: walls meet only at shared corners. Crossing walls are split and near corners are merged.
   - `fitOpenings`: doors and windows stay inside their wall and apart from each other.
   - `matchRooms`: each closed loop of walls has one room record, which keeps its name when the walls move.
3. `structureOf` derives corner joins, wall outlines and rooms. Its result is cached for as long as the wall and corner tables live, so moving furniture never touches it.
4. Both views draw the new plan. The 2D layers are memoised per record. `WallMesher` rebuilds only walls whose outline or openings changed, then merges all walls into one draw call. Equal furniture is drawn with instancing.
5. On release the same command is committed, which adds one undo step. Autosave follows 400 ms later.

## Finding rooms

Each wall has two sides, and each side belongs to exactly one region. `detectRooms` walks along a side and always takes the sharpest right turn at a corner, until it is back at the start. That traces every region once, in time that grows with the number of walls.

- The direction of a loop shows whether it encloses a room or is the outside of a group of walls.
- The outline is made of the joined wall corners, not the centre lines. The area is therefore the floor you can stand on, and walls plus rooms cover the building exactly once. A test checks this on a grid of nine rooms.
- A free-standing group of walls inside a room becomes a hole in it.

## Walk mode

The walker is a plain object that changes every frame, outside React state. Walls (without their door gaps), door leaves and furniture become convex blockers. A step is moved out of whatever it runs into, which makes the walker slide along walls.

## When something fails

| Failure | What happens |
| --- | --- |
| No WebGL 2 | The 3D pane says so. Drawing, furnishing and exports still work. |
| The 3D view throws | An error boundary offers to start it again. The plan is not affected. |
| Storage full or blocked | The header says the work is not being saved. |
| Damaged or newer file, broken link | A message gives the reason, and the open plan stays. |
| An edit that cannot fit, such as a door wider than its wall | The command changes nothing, and a message says why. |
