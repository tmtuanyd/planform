# Quality

## Test strategy

The risk is in the geometry and the document, so most tests are there. They run without a browser.

| Layer | What is tested | Where |
| --- | --- | --- |
| Geometry | Joins, room detection with islands, openings, wall meshes, snapping, collision, units, label placement | `src/geometry/*.test.ts` |
| Any sequence of edits | 40 seeds of 25 random commands each. The plan must meet all its rules after every command, undoing everything must return the first plan, and the file must read back the same. | `src/plan/invariants.test.ts` |
| File format | Round trip, damaged and newer files, and a version 1 file written by the version 1 code | `src/plan/projectFile.test.ts` |
| Samples | Each is a valid plan with named rooms and no furniture in the way | `src/samples/samples.test.ts` |
| 3D and walking | Only changed walls are rebuilt, clicks map back to walls, the walker starts in the open | `src/view3d/*.test.ts` |
| Main flows | Draw a room to exact lengths, add a door, undo, reload. Overlap warning. Walk. Export and reopen. The phone version. | `e2e/` |

There are 166 unit tests and 6 browser tests. CI (`.github/workflows/ci.yml`) runs lint, types, unit tests, the build, the size budget and the browser tests. In CI the 3D view is drawn in software. Those tests check that it works, not how it looks or how fast it is.

The look was checked by eye on screenshots at 1440 and 390 pixels in both themes. There are no visual regression tests. The exported GLB of a sample passed the Khronos glTF Validator with no errors or warnings.

## Performance

### Editing large plans

`npm run bench` times what one pointer move costs. The plan is a block of square rooms, each with four pieces of furniture. Figures are medians in milliseconds, on an Apple M4 Pro with Node 26.

| | 20 rooms, 49 walls | 100 rooms, 220 walls | 400 rooms, 840 walls |
| --- | --- | --- | --- |
| Move a corner, **before** | 3.4 | 18.3 | 96.5 |
| Move a corner, **after** | 0.5 | 2.7 | 15.9 |
| Check for overlaps | 0.1 | 0.9 | 11.2 |
| Build every wall | 0.6 | 2.5 | 10.0 |
| Rebuild after one corner moved | 0.4 | 1.2 | 3.7 |

A profile showed where the time went, and two changes removed most of it:

- Finding the middle of each room for its label measures the distance to every edge a few hundred times. It did so through a generator and small vector objects. Plain loops over coordinates took this step, together with the rest of room detection, from 15.6 to 1.6 ms on 100 rooms.
- Matching rooms to their old names tested every region against every old room by outline. A bounding box check now rejects nearly all pairs first.

These are times for the calculations alone. Drawing comes on top, and frame rates have not been measured. At 400 rooms the calculations take more than a 16 ms frame. That is far beyond a home, and the next steps would be a spatial index and a worker.

### Loading

| Download, gzip | Size | Budget in CI |
| --- | --- | --- |
| JavaScript before the plan appears | 138 kB | 150 kB |
| All JavaScript, with the 3D view and exports | 616 kB | 650 kB |

Core Web Vitals of the production build, served locally, medians of five runs in headless Chromium:

| | Largest Contentful Paint | Layout shift | Slowest interaction |
| --- | --- | --- | --- |
| Desktop, 1440 px, no throttling | 0.08 s | 0.0003 | 40 ms |
| Phone, 390 px, plan view, slow 4G and 4× slower CPU | 1.3 s | 0 | 72 ms |

The interactions were a click on the plan and four key presses. These are lab figures, not data from visitors.

Phones open in 3D. Under the same throttling the first paint there is the loading message, and the 3D view arrives after about 4.7 s. Three.js and the effects are most of that.

## Accessibility

- Every tool has a button and a key. In the plan, N steps through everything, the arrow keys move the selection, and what gets selected is announced.
- Text colours meet WCAG AA in both themes, calculated from the design tokens. The lowest ratio is 4.98 to 1.
- Animations are switched off when the system asks for less motion.
- Not covered: no test with a screen reader was done, walls can only be placed with a pointer, and the 3D view has no text alternative beyond the list of rooms.

## Security

There is no server, account or secret. What remains is content from strangers, in a project file or a share link.

| Risk | Answer |
| --- | --- |
| Malformed or hostile data | Every plan from outside goes through one function, `readProject`. The schema limits numbers, sizes, the number of records and the values allowed. |
| A small link that unpacks to a huge plan | Unpacking stops at 8 MB. Files over 10 MB are refused. |
| Code in a name | React escapes text, and the SVG export escapes it as well. |
| A link that replaces your work | Opening it can be undone, which brings your plan back. |

Still open: a plan within the limits (20,000 records in each table) can be large enough to make the page slow. The host should send a Content Security Policy, because this repository does not set one.

## Known limits

- One storey. Straight walls. Rectangular openings. No stairs or roofs.
- One thing can be selected at a time.
- Drawing walls needs a screen at least 768 pixels wide.
- Phones leave out ambient occlusion to save battery.
- The sun follows the time of day, not a real place, date or compass direction.
- Room labels estimate the width of text, so a very wide name can touch a wall.
- The SVG sheet names Mona Sans but does not contain it. Without the font, another sans serif is used.
- Two tabs overwrite each other's autosave.
- Only Chromium was tested.
