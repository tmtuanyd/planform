# Planform

A floor plan editor that runs in the browser. Draw a home in 2D, see it at once in 3D, furnish it, and walk through it.

**Live demo: <https://planform-rho.vercel.app>**

![The Harbour flat sample: the plan on the left, the same home as a 3D model on the right](docs/images/split.jpg)

It opens on a furnished sample home, so there is nothing to set up. No account, no server: plans stay in your browser.

- **Draw** walls with snapping to the grid, to angles and to other corners, or type an exact length. Drag a corner and the connected walls follow.
- **Rooms appear by themselves** when walls close a loop, with a name, a floor, and an area measured between the wall surfaces.
- **Doors and windows** belong to a wall and move with it. In 3D they are real openings that let daylight in.
- **Furnish** from 33 pieces, in 2D or 3D. Planform warns when furniture overlaps, stands in a wall or blocks a door.
- **Walk** through at eye height with collisions, by keyboard, mouse or touch.
- **Undo and redo** cover every action. Work is saved automatically.
- **Export** a dimensioned A3 drawing sheet (SVG), the 3D model (GLB), or a project file. A share link carries the whole plan.
- Metric and imperial, light and dark. Phones get viewing, walking and light editing instead of the full editor.

![Walking through the same home at eye height](docs/images/walk.jpg)

## Run it

Needs Node 22.18 or later, which runs the TypeScript in `scripts/` directly.

```sh
npm install
npm run dev        # http://localhost:4102
```

| Command | What it does |
| --- | --- |
| `npm run build`, `npm run preview` | Production build, served on port 4102 |
| `npm run lint`, `npm run typecheck`, `npm test` | Static checks and unit tests |
| `npm run test:e2e` | Browser tests on the production build (run `npx playwright install chromium` once) |
| `npm run check:bundle` | Fails when a download is over its size budget |
| `npm run bench` | Times editing on plans of up to 400 rooms |

`dist/` is a static site that works from any path. It needs no environment variables.

## How it is built

React 19, TypeScript, Tailwind 4, React Three Fiber and Zustand, built with Vite.

There is one document, the plan. Every change is a command, and a pure function turns the old plan and a command into a new plan. The 2D drawing, the 3D model and the exports are all derived from that plan. The geometry behind them (joining walls, finding rooms, cutting openings, collisions) is plain TypeScript that knows nothing about React or Three.js, and a lint rule keeps it that way.

[docs/architecture.md](docs/architecture.md) has the diagram and the data flow.

## Decisions

Each links to a record with the options, the costs and when to think again.

1. [Walls are a graph of shared corners](docs/adr/0001-wall-graph.md). Rooms and joins follow from it, and every edit has to restore its rules.
2. [Commands with stored plans, not inverse operations](docs/adr/0002-command-history.md). Undo cannot be wrong, at the price of some memory.
3. [Wall meshes are built directly, without boolean geometry](docs/adr/0003-wall-meshes.md). Fast and exact, but only for rectangular openings.
4. [A versioned file, validated and migrated on the way in](docs/adr/0004-file-format.md). Old files keep opening, and old rules have to stay in the code.
5. [No server, and Vite instead of Next.js](docs/adr/0005-client-only.md). Free to host and private, without accounts or working together live.

## Known limits

One storey, straight walls, rectangular openings. No PDF export: print the SVG sheet, which has its true size. No drawing of walls on phones. The sun follows the time of day but not a place or a date. The full list, with test strategy and measurements, is in [docs/quality.md](docs/quality.md), and the work is broken down in [docs/tasks.md](docs/tasks.md).

## Credits

This is a personal project. [pascalorg/editor](https://github.com/pascalorg/editor), [blueprint-js](https://github.com/aalavandhaann/blueprint-js) and [arcada](https://github.com/mehanix/arcada) showed what a plan editor in the browser can be. No code was copied from them. Fonts and libraries are listed in [CREDITS.md](CREDITS.md).

[MIT](LICENSE)
