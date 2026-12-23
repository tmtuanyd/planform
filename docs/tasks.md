# Tasks

The work as technical tasks. There is no backend, for the reasons in [decision 5](adr/0005-client-only.md), so the depth is in the engine. "Done" means the criteria were met and checked as described.

## Engine

### E1. Wall graph and joins: done
**Goal:** connected walls that behave as one structure.
**Accepted when:** crossing or touching walls are split at a shared corner; corners join without gaps or overlaps at any angle and thickness; editing always ends.
**Verified by:** `joins.test.ts`, `commands.test.ts`, and the random edits in `invariants.test.ts`. Those found an endless loop that is described in [decision 1](adr/0001-wall-graph.md).

### E2. Room detection: done
**Goal:** rooms and areas without marking them by hand.
**Accepted when:** every closed loop gives one room; area is measured to the wall surface; a free-standing group of walls is taken off the area; a room keeps its name when its walls move or it is split.
**Verified by:** `rooms.test.ts`, `commands.test.ts`, and a check on a nine-room grid that walls and rooms cover the building exactly once.

### E3. Commands and history: done
**Goal:** undo for every action.
**Accepted when:** all changes go through `applyCommand`; a drag or a run of nudges is one step; undoing everything gives back the first plan.
**Verified by:** `invariants.test.ts` and the browser tests.

### E4. Project file with migrations: done
**Goal:** files that keep opening as the format changes.
**Accepted when:** a real version 1 file opens; damaged and newer files are refused with a reason; nothing from outside skips validation.
**Verified by:** `projectFile.test.ts`, `shareLink.test.ts`, and a browser test that opens a damaged file.

### E5. Speed on large plans: done
**Goal:** a corner drag on 100 rooms takes well under a frame of 16 ms.
**Accepted when:** the cost is measured before and after, and can be measured again.
**Verified by:** `npm run bench`. It went from 18.3 to 2.7 ms. See [quality](quality.md#performance).

### E6. Move heavy work to a worker: not started
**Goal:** keep plans of 400 rooms smooth.
**Why it waits:** the calculations fit in a frame for any home. A worker would make every preview asynchronous.

## Interface

### F1. Plan editor: done
**Goal:** draw a plan to exact sizes.
**Accepted when:** walls snap to grid, angles and corners; typed lengths are exact; openings attach to walls; choosing a tool does not move the drawing; metric and imperial both work.
**Verified by:** `snap.test.ts`, `units.test.ts`, and a browser test that draws a room by typing its lengths.

### F2. 3D model: done
**Goal:** the same plan as a well-lit model.
**Accepted when:** openings are real; only changed walls are rebuilt; furniture can be placed, dragged and turned; a message appears without WebGL.
**Verified by:** `wallMesh.test.ts`, `planGeometry.test.ts`, and by hand in the browser for dragging.

### F3. Walk mode: done
**Goal:** move through the home at eye height.
**Accepted when:** walls, door leaves and furniture stop the walker, who slides along them; doors let the walker through; it works by keyboard, mouse and touch.
**Verified by:** `collision.test.ts`, `walkState.test.ts` and a browser test for the keyboard. The touch stick was not tested on a real phone.

### F4. Furniture and warnings: done
**Goal:** see at once what does not fit.
**Accepted when:** overlaps with furniture, walls and door swings are listed and marked; chairs may go under tables, and rugs under everything.
**Verified by:** the check that samples are free of conflicts, and a browser test.

### F5. Exports: done
**Goal:** take the work elsewhere.
**Accepted when:** the SVG sheet has a standard scale, dimensions and true size; the GLB opens in other tools; the project file opens again without loss.
**Verified by:** `planSheet.test.ts`, the Khronos glTF Validator on one sample, and a browser test.

### F6. Phone version: done
**Goal:** a good view of a home on a phone, with small edits.
**Accepted when:** plan, 3D and walk work at 390 px; names, finishes and furniture can be changed; no control covers another.
**Verified by:** the phone browser test and screenshots in both themes.

### F7. Visual regression tests: not started
**Goal:** notice when the look changes by accident.
**Why it waits:** software rendering in CI differs from a real graphics card, so 3D images need a stable setup first.

## Delivery

### D1. CI with a size budget: written, not yet run on GitHub
**Goal:** nothing that breaks the checks reaches the main branch.
**Accepted when:** lint, types, tests, build, size budget and browser tests run on every push.
**Verified by:** running each command locally. The workflow itself runs for the first time after the repository is published.
