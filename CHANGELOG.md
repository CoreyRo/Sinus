# Sinus changelog

## [0.3.0](https://github.com/CoreyRo/Sinus/releases/tag/v0.3.0) · Release candidate

- Build and simulate a local agent workflow in Harness Studio, then export a standalone runner. Newly registered agents appear immediately in chat.
- Give agents access to individual Command Center widgets and use dashboard boards, charts and meters to track work.
- Use the Blood theme across chat, Serum and the workspace tools. Review the exact Aorta edit preview before approving changes, and see explicit Codex tool failures in the progress display.
- The Windows setup is prepared unsigned. Checksums verify file integrity. Windows may warn when launching setup.

- Narrowed terminal access to the PTY service and removed unused native permissions from the webview helper.
- Moved application code into feature folders under `src/`. Native builds now collect sources recursively, and the Serum sync script accepts both flat and nested Serum source trees.
- Source builds and the in-app installer now use Blood 0.0.30. Native host builds verify the frozen dependency lock.

## [0.2.0](https://github.com/CoreyRo/Sinus/releases/tag/v0.2.0) · 2026-12-31

- Open a local project, send a prompt to one configured coding agent or several, and review their changes in the embedded Serum editor.
- Windows x64 downloads include an unsigned installer and a portable ZIP. Linux x86-64 downloads include a portable tarball and a Debian package. The release includes SHA-256 checksums.
- Review dictated text before sending. Windows speech recognition can append inaccurate words. Linux dictation, mixed-scale monitor removal, hardware graphics, clean installations and upgrades received limited testing.
