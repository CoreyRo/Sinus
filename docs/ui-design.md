# Native UI design and acceptance

## Before coding

Inspect the supplied, approved reference at its actual dimensions. Measure the relevant bounds, corner radii, margins, padding, gaps, and type sizes and weights. Identify icon sizes, strokes, colors and states. Record the measurements once for the team. If a detail is unreadable, identify it as unverified.

Trace each affected action from its visible control to its handler. Check existing menus, shortcuts and shared components for the same action. Reuse the project’s buttons, pickers, spacing and type styles. Keep controls in their approved locations. Carry accepted corrections into this project’s guidance so later changes preserve them. Require an explicit design change before moving an action or restoring a removed control.

## Approved controls

- Use 2–3 px corner radii on Settings surfaces and a 12 px corner radius on the composer.
- For composer controls, use tonal fills. The 6–8 px corner radius is a working default until an approved reference supplies an exact measurement. Leave idle buttons free of outlines. Preserve visible keyboard focus and distinct hover, pressed and disabled states.
- Anchor pickers to the triggering control. Use a neutral surface sized to the contents within the viewport. Mark the selected row with a check. Keep provider and recipient selection in their approved controls and omit repeated selector bars.

## Native acceptance

### Whole-screen design review

Review every new review screen as a complete composition at desktop and compact widths. Verify a clear hierarchy between the title, navigation, section headings, supporting text and actions. Reject layouts where the title and tabs compete for space, text has uniform visual weight, actions are scattered, or previews and modal content lack clear grouping. Passing hit tests alone does not satisfy this review.

Use consistent spacing to separate sections and keep related controls together. Group the preview with its heading and distinguish it from package details and permissions. Use neutral language for ordinary permissions and reserve danger styling for destructive actions. Keep actions scoped to the section or modal they affect, with the primary action and cancel action grouped together. Check both widths for wrapping, clipping and clear selected and inactive navigation states.

### Marketplace layout

Align the marketplace header, tabs and content to the same left edge. Present extension collections in a responsive grid that uses the available width with matching outer margins. Collapse columns as space decreases and keep the layout left aligned at compact widths. Avoid a centered narrow page. Keep this layout specific to the marketplace and preserve approved layouts on other screens.

Capture populated Browse, Installed and widget review states at desktop and compact widths. Check grid sizing, alignment, readable details and grouped actions in the rendered captures.

### Workspace review and wide-screen geometry

Use the available width for workspace review and Command Center layouts. Align the header, dividers, content and footer to consistent outer margins. Show workspace review diff panes side by side at equal widths when space permits. Stack panes at compact widths and keep buttons sized to their content. Avoid centering the page or imposing a narrow maximum width.

Add wide-screen geometry regression checks for header and footer alignment, pane widths, divider placement and extension grid margins. Check compact stacking and content-sized buttons as well. Compare rendered captures with the approved references after geometry changes.

### Screenshot acceptance

Independently audit every screenshot before presenting it. Review the whole screen against the user-approved references, [Material Design](https://m3.material.io/) best practices and the rest of the application. Compare matching viewport dimensions and supported themes. Check hierarchy, typography, spacing, alignment, surfaces, navigation, colors, component states and clear selection.

Inspect the actual rendered colors and surrounding surfaces, including status labels, overlays, selected, hover, pressed and focus states. Check that related controls and previews are grouped, actions are scoped, and text and icons remain readable. Reject failures with specific findings, return them to the owner for correction and require corrected captures before presentation. Record unverified states. Verify interactions separately because a screenshot cannot establish behavior.
### Integrated verification

Assign one writer per file. Share the reference measurements, focused test results and captures. Give one owner the integrated verification run and reuse passing evidence while the relevant files are unchanged.

Render the integrated native application with synthetic data. Capture desktop and compact widths, open and closed panels or pickers, and sparse and empty content. Include the surrounding viewport and the edges of open surfaces so clipped text, icons, rows and hit targets can be checked. Confirm that the actions still work at each affected width.

The coordinator personally compares the native captures with the approved reference at matching dimensions before acceptance. Check placement, margins, radii, typography, icons, colors, selection and clipping. Correct visible differences and recapture the affected states. Record what was exercised and any unverified state. The team owns this check without assuming the user will perform QA.
