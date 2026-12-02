# Shopping list linked to tasks (E04) — implementation run

- **Date:** 2026-12-02
- **Spec:** .ai/specs/2026-12-02-shopping-list.md
- **Outcome:** in progress

Source doc: .ai/specs/2026-12-02-shopping-list.md
Engine: om-auto-create-pr (steps: 17, --loop: no)

## Goal

Ship the spec's two phases: a per-user shopping list at `/shopping` (#114), and purchases linked to tasks with the "requires purchase" marker and purchase-aware delete/complete dialogs (#115).

## Scope

`db` (two migrations on `shopping_items`), `core` (schemas, `ensureShoppingList`, shopping services, purchase-aware task services), `app` (`/shopping` page, Route Handlers, hooks, header nav), `ui` (shopping components, markers, task-row menu, dialogs), browser integration tests, threat model, design-system doc, Delta archive into `.ai/specs/capabilities/`.

**Non-goals** (from the spec and brief): categories, quantities, per-shop lists, reordering items, offline queue, SSE live updates, sharing (E05), list deletion UI.

## Implementation Plan

Phases and Steps mirror the spec's Implementation Plan (steps 1–17); see the spec for each step's detail.

## Risks

- Schema change (risk-high per spec): additive, on a table that is empty in production.
- New 409 paths on delete and complete; characterized first (step 9), covered by concurrency integration tests.
- Browser tests are timing-sensitive (see `.ai/lessons.md`); reuse `test/helpers.ts` waits.

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles.

### Phase 1: the list (#114)

- [ ] 1.1 Migration and schema
- [ ] 1.2 Core schemas
- [ ] 1.3 ensureShoppingList
- [ ] 1.4 Shopping services
- [ ] 1.5 Route Handlers
- [ ] 1.6 UI components
- [ ] 1.7 App wiring
- [ ] 1.8 Browser test, threat model, design-system doc

### Phase 2: links to tasks (#115)

- [ ] 2.1 Characterize delete and complete
- [ ] 2.2 Migration task_id
- [ ] 2.3 Views with purchases
- [ ] 2.4 addPurchase and route
- [ ] 2.5 Purchase-aware delete and complete
- [ ] 2.6 UI for purchases
- [ ] 2.7 App wiring for purchases
- [ ] 2.8 Browser test for purchases
- [ ] 2.9 Archive the Delta

## Steps taken

## Verification

## Problems / open questions

## Lessons recorded
