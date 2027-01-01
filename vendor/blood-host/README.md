# Native Blood host

Sinus builds and tests against Blood 0.0.30 with project-local native UI changes. The compiler stays in its installed location. The build reads pinned packages from the Blood cache and writes patched sources, objects and compiler state to a fresh private workspace.

The source release also supports a fully offline build. Extract the Sinus and Blood source archives, set `SINUS_BLOOD_SOURCE` to the extracted Blood directory containing `pkg/`, then run the standard platform build. This mode verifies the same package bytes as the cache route. Set `BLOOD_BIN` to select an installed compiler. A prepared cache may instead be selected with `BLOOD_CACHE_DIR` or `SINUS_BLOOD_PACKAGES` (the directory containing the package hash directories).

[sources.json](sources.json) pins the original lockfile, the complete exported package trees and the ordered patch series. Each package tree digest covers sorted UTF-8 relative paths, a zero byte, the lowercase SHA-256 of each file's original bytes and a newline. Nested packages are verified separately. Upstream Blood is distributed under [its MIT license](../../licenses/blood/LICENSE) with its accompanying component and Unicode notices.

The standalone harness uses [blood-scoped-fs 0.1.0](https://github.com/CoreyRo/blood-scoped-fs/tree/d931cbe7f239cfbaf577c45d0f797253992c034e/library). Blood checks the Git commit and BLAKE3 package digest during `blood pkg fetch --frozen`. The host independently verifies the complete library tree and license before compiling. A source checkout needs the fetched package cache. An extracted Sinus source release already contains these files at `vendor/upstream/scopedfs/` and builds offline alongside the matching Blood sources.

The native packages become workspace members in the temporary checkout because Blood 0.0.30 resolves local paths through workspace membership. The host copies `main.blood`, `package.blood` and the `.blood` files under `src/`, preserving feature subdirectories. It generates a workspace manifest for the patched dependencies. The stage retains all Sinus and vendored Serum application tests. It omits the original native dependencies' separate test files and their test-only dependencies. New host-only regression tests can live alongside the patch that adds them. All compilation uses the private cache and the local workspace lock.

Use `node vendor/blood-host/build.cjs test -k "test text"` for focused tests. For an inspectable checkout run `node vendor/blood-host/build.cjs prepare NEW_DIRECTORY` and follow its printed workspace and cache paths. Regular build and verification commands remove their temporary workspace on exit. On Linux the AT-SPI companion uses the system ATK bridge development packages. Release packaging requires the compiled companion.

## Terminal permissions

The application supplies the first-party `pty.PtySys` service. It no longer requests general `std.os.Libc` access or declares its own native symbols. [The PTY patch](patches/60-pty-io.patch) keeps POSIX read, write and close operations private to that service. Callers can operate on a live linear `Pty` handle, without a public API for passing arbitrary file descriptors. Windows still uses the upstream ConPTY backend.

The POSIX implementation retries interrupted I/O, uses a monotonic deadline for timed reads and drains output on hangup. The terminal worker uses a 30 ms read timeout so it can process resize, input and shutdown requests between reads. The PTY and UI dependencies still execute native code with the user's operating system permissions. Review these dependencies and their patches as part of the build.

Run `node vendor/blood-host/build.cjs test -k "shell engine"` to exercise terminal sessions. On Linux, use a process supervisor that reaps exited children, such as Docker with `--init`.
