# 2. Commands with stored plans, not inverse operations

**Status:** accepted

## Context

Undo has to cover every action. One edit can have wide effects: moving a wall may split another, drop a window and create a room.

## Options

1. **Commands with a hand-written inverse.** Little memory. Each command needs a second function that undoes all side effects, and a mistake there damages plans silently.
2. **Patches**, recorded by a library such as Immer. No inverses to write. The history stores what changed but not what the user meant.
3. **Commands as data, with the plan before and after.** Plans are immutable, so both share every record that did not change.

## Decision

Option 3. `applyCommand(plan, command)` in `src/plan/commands.ts` is the only way to get a changed plan. `src/plan/history.ts` stores the command, a label for the button, and both plans.

The same function gives the live preview: while dragging, the command is applied to the committed plan and the result is shown but not stored. What you see is what you will get.

Repeated nudges merge into one step.

## Costs

- An undo step copies the tables it changed. The history is capped at 300 steps.
- Commands must be deterministic, so the counter for new ids lives in the plan and not in the app.

## Revisit when

Several people edit one plan. Commands could be sent to others as they are, but two people's edits need an order or a merge rule, and undo must then skip the other person's work.
