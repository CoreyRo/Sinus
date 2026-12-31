# Sinus development

Aorta takes priority for every Blood task, including reviews and delegated work. Read [.agents/skills/aorta/SKILL.md](.agents/skills/aorta/SKILL.md) before editing. Use its local host workflow. Do not start nested model sessions, change provider settings or send files as part of verification.

1. From the Sinus root in PowerShell 7, set `$env:AORTA_NO_UPDATE_CHECK = '1'`. Use the [Windows build discovery and doctor checks](README.md#build-on-windows) to set `$H`. They check the checkout, user installation, migrated Artery installation and PATH. Confirm Aorta 0.3.0, Blood 0.0.28 and the compiler path before running local checks. [Aorta installation guide](https://github.com/CoreyRo/Aorta/blob/main/docs/INSTALL.md)
2. Each worker must run Aorta locally and report its check. Use `& $H context pulse.symbol`, `& $H reuse keyword` and `& $H ask 'question'` for discovery. If Aorta 0.3.0 prepare rejects Blood's grouped test map, use context and reuse plus targeted test searches. Use the doctor reported compiler for exact signatures and builds.
3. Add regression tests. Run `node vendor/blood-host/build.cjs test -k "test substring"` and `node vendor/blood-host/build.cjs finish $H` so verification uses the native host shipped by both builds. In a shared swarm the coordinator runs these gates once for the integrated tree to avoid concurrent builds. Report failures and untested behavior. Do not substitute a filtered run for full verification.
4. Aorta's native release is Windows x64. Run Linux portability tests with the same pinned Blood version after Aorta validation. Keep the native CI checks for clean machines.

These instructions govern development of Sinus. The user's selected chat provider and model remain independent.
