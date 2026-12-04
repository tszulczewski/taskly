# SHOPPING-001 — Header controls clear the phone safe area

| Field | Value |
| --- | --- |
| Implementation | [Shopping browser suite](../../../test/shopping-browser.integration.test.ts) › `keeps the sticky header controls inside the top safe area on a phone` |
| Category | SHOPPING |
| Priority | Medium |
| Type | UI |
| Source requirement | Issue #121, safe area and sticky shell |
| Prerequisites | A signed-in user and a 390 × 600 viewport |

## Scenario

Given a signed-in user on a phone with a 59 px top inset, when they open Shopping, then the sticky header controls sit below the inset.

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Open Shopping in the phone viewport. | The viewport opts into edge-to-edge rendering. |
| 2 | Apply a 59 px top safe-area inset. | The Taskly name, theme switch and sign-out control all clear the inset. |

## Edge cases

SHOPPING-002 covers scrolling and keyboard focus in the presence of the bars.
