# 4. A versioned file, validated and migrated on the way in

**Status:** accepted

## Context

Plans live in saved files, in browser storage and in links that other people open. They outlast the code that wrote them, and a file or link can hold anything.

## Options

1. **Trust the JSON.** No work now. The first change of format breaks saved plans, and a damaged file crashes somewhere in the geometry.
2. **Accept every shape with optional fields.** The rest of the code then has to handle every past format.
3. **A version number, one migration per step, then a strict schema.**

## Decision

Option 3. The path is the same for files, storage and links:

1. Check the envelope: format name and version. A newer version is refused, with advice to reload.
2. Run the migrations one step at a time (`src/plan/migrations.ts`).
3. Validate with Zod, including limits on sizes and on the number of records, and that every reference exists.
4. Run `settle`, because a well-formed file can still break the rules between walls, openings and rooms.

The format really changed once, when furniture got its own size and rooms got a wall colour. The test for it reads a file written by the old code.

## Costs

- Migrations must not depend on code that can change. The furniture sizes of version 1 are therefore copied into the migration.
- The first load includes Zod.

## Revisit when

Files grow to where parsing on the main thread is felt, or something other than Planform has to write them.
