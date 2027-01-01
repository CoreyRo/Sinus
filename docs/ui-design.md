# Native UI design and acceptance

## Before coding

Inspect the supplied, approved reference at its actual dimensions. Measure the relevant bounds, corner radii, margins, padding, gaps, and type sizes and weights. Identify icon sizes, strokes, colors and states. Record the measurements once for the team. If a detail is unreadable, identify it as unverified.

Trace each affected action from its visible control to its handler. Check existing menus, shortcuts and shared components for the same action. Reuse the project’s buttons, pickers, spacing and type styles. Keep controls in their approved locations. Carry accepted corrections into this project’s guidance so later changes preserve them. Require an explicit design change before moving an action or restoring a removed control.

## Approved controls

- Use 2–3 px corner radii on Settings surfaces and a 12 px corner radius on the composer.
- For composer controls, use tonal fills. The 6–8 px corner radius is a working default until an approved reference supplies an exact measurement. Leave idle buttons free of outlines. Preserve visible keyboard focus and distinct hover, pressed and disabled states.
- Anchor pickers to the triggering control. Use a neutral surface sized to the contents within the viewport. Mark the selected row with a check. Keep provider and recipient selection in their approved controls and omit repeated selector bars.

## Native acceptance

Assign one writer per file. Share the reference measurements, focused test results and captures. Give one owner the integrated verification run and reuse passing evidence while the relevant files are unchanged.

Render the integrated native application with synthetic data. Capture desktop and compact widths, open and closed panels or pickers, and sparse and empty content. Include the surrounding viewport and the edges of open surfaces so clipped text, icons, rows and hit targets can be checked. Confirm that the actions still work at each affected width.

The coordinator personally compares the native captures with the approved reference at matching dimensions before acceptance. Check placement, margins, radii, typography, icons, colors, selection and clipping. Correct visible differences and recapture the affected states. Record what was exercised and any unverified state. The team owns this check without assuming the user will perform QA.
