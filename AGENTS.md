# Sinus development

Aorta takes priority for every Blood task, including reviews and delegated work. Read [.agents/skills/aorta/SKILL.md](.agents/skills/aorta/SKILL.md) before editing. Use its local host workflow. Do not start nested model sessions, change provider settings or send files as part of verification.

1. From the Sinus root in PowerShell 7, set `$env:AORTA_NO_UPDATE_CHECK = '1'`. Use the [Windows build discovery and doctor checks](README.md#build-on-windows) to set `$H`. They check the checkout, user installation, migrated Artery installation and PATH. Confirm Aorta 0.3.2, Blood 0.0.30 and the compiler path before running local checks. [Aorta source setup](docs/runners.md#windows-provisioning)
2. Each worker must run Aorta locally and report its check. Use `& $H context pulse.symbol`, `& $H reuse keyword` and `& $H ask 'question'` for discovery. If Aorta 0.3.2 prepare rejects Blood's grouped test map, use context and reuse plus targeted test searches. Use the doctor reported compiler for exact signatures and builds.
3. Add regression tests. Run `node vendor/blood-host/build.cjs test -k "test substring"` and `node vendor/blood-host/build.cjs finish $H` so verification uses the native host shipped by both builds. In a shared swarm the coordinator runs these gates once for the integrated tree to avoid concurrent builds. Report failures and untested behavior. Do not substitute a filtered run for full verification.
4. Build Aorta 0.3.2 from its pinned source with Blood 0.0.30 on Windows x64 or Linux x86_64. Run Linux portability tests with the same compiler. Keep the native CI checks for clean machines.

These instructions govern development of Sinus. The user's selected chat provider and model remain independent.

## Native UI changes

Follow the [project UI design and acceptance rules](docs/ui-design.md) before coding and when reviewing native UI changes.

Audit every screenshot before presentation. Independently review the whole screen against the user-approved references, Material Design best practices and app-wide consistency. Check hierarchy, spacing, alignment, typography, colors, component states and clear selection. Reject failures, return specific findings to the owner and require corrected captures before presentation. Record unverified states.

### Workspace width on every screen

Use the full available pane width on every screen, including secondary views. Left-align workspace content and give headers, dividers, grids, lists, previews and action rows consistent side insets. Adapt grid columns to the pane and stack sections at compact widths. Reject fixed workspace width caps, centered content columns and unexplained blank strips on the right. Keep buttons, pickers and other controls compact. Only intentional modals, docks and reading columns may constrain their own width. Keep the surrounding workspace responsive.

Reject screenshots until the whole screen has been checked at both wide and compact widths, including secondary states such as open panels, populated previews, confirmations and empty results. Check both pane edges for alignment, clipping and unused width. Require a width regression test for each affected layout that resizes the pane, verifies content reaches both insets and checks compact reflow without clipping.

## Working on any task

Before starting, inspect the existing implementation and prior project decisions. Establish the agreed scope and observable acceptance criteria from the request. Resolve material ambiguities before changing behavior. Preserve approved behavior, placement and removals unless the request explicitly changes them. Keep speculative changes outside the task.

Give each worker the relevant reference, acceptance criteria, file ownership and existing evidence. Reuse verified findings and test results where the inputs still match. Repeat an investigation or check only when something changed or a coverage gap remains. Report the result, evidence and material blockers succinctly.

For an explicitly requested swarm, check active work and available capacity at every task completion, blocker and CI transition. Immediately dispatch independent ready work across implementation, review, verification and integration. Name an owner and the next unblocking step for each remaining item. Respect worker limits, exclusive file ownership and safety and approval holds. Avoid duplicate work. Before closing, recheck each completion receipt against the integrated revision, including test results, captures and CI status as applicable. Never wait for a user status prompt to follow through.

Automate the checks that establish acceptance. When a dependency is unavailable, use a representative mock where feasible and identify what the mock proves and what remains unverified. Keep corrections to these working rules in this project.
