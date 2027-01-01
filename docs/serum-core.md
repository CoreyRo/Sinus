# Shared Serum editor core

Sinus uses the Serum IDE's Blood library for line editing, line endings, project browsing and conflict-checked file saves. The standalone Serum IDE and Sinus keep their own UI and application state.

The workspace resolves the `serum` package at `vendor/serum`. The Sinus source archive includes the core, its tests and its AGPL-3.0-only license. A clean build needs only the Sinus source and its normal pinned Blood dependencies.

From the Sinus root, use PowerShell 7 to verify the vendored files offline.

```powershell
./scripts/sync-serum-core.ps1
```

To restore the pinned files from a local Serum checkout, run the following command with that checkout's path.

```powershell
./scripts/sync-serum-core.ps1 -SerumRoot /path/to/Serum
```

The sync accepts the original flat `core/` layout and the `core/document/`, `core/project/` and `core/merge/` feature folders. It verifies the same pinned bytes and keeps the vendored files flat. In the feature layout, Serum's index and diagnostics modules and their tests under `core/language/` stay upstream. The sync rejects other unrecognized files.

For an intentional update, review the upstream `core/` changes and the upstream `LICENSE`. Update the filenames and SHA-256 hashes in `scripts/serum-core.lock.json` for the approved snapshot. Hash UTF-8 text with LF line endings and no BOM. Remove retired vendor files as part of the reviewed change. Run the sync command, review the vendor diff, then run the workspace tests. The script checks the input filenames and hashes before writing files.

Copyright © 2026 Corey Rodems. [Upstream Serum IDE](https://github.com/CoreyRo/Serum) · [Vendored license](../vendor/serum/LICENSE)
