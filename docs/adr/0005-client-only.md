# 5. No server, and Vite instead of Next.js

**Status:** accepted

## Context

The editor should open at once and be tried without an account. Next.js and Vite were both open choices.

## Options

1. **Next.js with accounts and a database.** Plans on every device, and a base for working together. It brings sign-in, hosting cost and the duty to protect other people's data.
2. **Next.js as a static site.** The framework's strengths are server rendering, routing and data loading. This app has one page, and that page is a canvas that only exists in the browser.
3. **Vite and a static build.**

## Decision

Option 3. Plans are saved in the browser and can be downloaded as a file. A share link holds the whole plan, compressed, after the `#`. Browsers do not send that part of an address to the server, so whoever hosts the site cannot see shared plans.

The 3D view is loaded separately, so the plan appears before Three.js has arrived.

## Costs

- A plan stays on one device unless it is exported or shared.
- Clearing the browser's data deletes it.
- A link is a copy. Later edits do not reach the person who has it.
- Links of large plans are long, and some chat apps cut them. A shortened link is refused with a message.
- Two tabs overwrite each other's autosave. The last one to save wins.

## Revisit when

People need their plans on several devices or want to edit together. The file format and the commands could stay as they are, with a small API for storage in front.
