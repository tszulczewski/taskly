# SHOPPING-002 — Keyboard focus clears the sticky bars

| Field | Value |
| --- | --- |
| Implementation | [Shopping browser suite](../../../test/shopping-browser.integration.test.ts) › `keeps shopping row focus between the sticky bars when tabbing on a phone` |
| Category | SHOPPING |
| Priority | Medium |
| Type | UI |
| Source requirement | Issue #121 and the design system's visible keyboard-focus rule |
| Prerequisites | A signed-in user with 16 shopping items and a 390 × 600 viewport |

## Scenario

Given a shopping list taller than the phone viewport, when the user tabs forward and backward through the rows, then each focused control is visible between the bars.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open Shopping and focus the quick-add field. | The list and the bottom navigation are visible. |
| 2 | Tab forward into and through the list. | Each focused checkbox and item menu is visible above the navigation. |
| 3 | Press Shift+Tab back through the list. | Each focused row control is visible below the sticky header. |

## Edge cases

SHOPPING-001 covers a top safe-area inset on a phone.
