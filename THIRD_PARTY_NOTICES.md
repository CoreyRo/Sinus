# Software, artwork and font notices

Sinus and Serum IDE are copyright © 2026 Corey Rodems and licensed under the
[GNU Affero General Public License version 3 only](LICENSE). See
[TRADEMARKS.md](TRADEMARKS.md) for the names and logos. The components below
retain their own licenses. Keep their notices with copies of the software.

## Runtime and build tools

* [Blood 0.0.30](https://github.com/anomalyco/blood/tree/v0.0.30) supplies the
  runtime, standard library and packages pinned in package.lock. See the
  [Blood MIT license](licenses/blood/LICENSE), [component notices](licenses/blood/THIRD-PARTY-NOTICES.md)
  and [Unicode License V3](licenses/blood/UNICODE-LICENSE.txt). Some notices
  cover build tools only. Sinus applies the [native host changes](vendor/blood-host/README.md) to verified copies of these sources at build time. The application source archive includes the changes and Linux AT-SPI companion source.
* The standalone harness links blood-scoped-fs for bounded file reads, checkpoint storage and retrieval indexes. The [MIT license](licenses/scopedfs/LICENSE) accompanies the binaries. The application source archive includes the corresponding Blood and native C sources under `vendor/upstream/scopedfs/`.
* Linux packages contain [wgpu-native v29.0.1.1](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1).
  The library licenses are in `licenses/wgpu-native/LICENSE.MIT` and
  `licenses/wgpu-native/LICENSE.APACHE` inside those downloads. The
  [Rust and graphics dependency notices](licenses/wgpu-deps/NOTICE.txt)
  identify the audited shared library. Linux uses the system FreeType
  library. Portions of this software are copyright © The FreeType Project
  (www.freetype.org). All rights reserved.
* The bundled sinus-webview helper includes code derived from Cyclops, copyright
  2026 jimnguyendev, under the MIT license. Both the license and source
  provenance ship in `licenses/sinus-webview/` beside the executable.
* Windows requires the separately installed [Microsoft Visual C++ x64 runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist).
  The setup wizard is built with [Inno Setup](https://jrsoftware.org/isinfo.php)
  by Jordan Russell and Martijn Laan. Its own notices remain part of Setup.

Each release provides corresponding application, Blood and wgpu source archives
next to the binary downloads. See the [build instructions](README.md#build-and-verify).

## Aorta artwork

Sinus uses the coral Aorta icon on the chat tab and the coral Aorta logo in
the chat panel. Both images come from the v0.3.0 artwork archives published
by the Aorta project, created by Corey Rodems.
[Aorta icon archive](https://github.com/CoreyRo/Aorta/releases/download/v0.3.0/Aorta-Icon.zip) ·
[Aorta logo archive](https://github.com/CoreyRo/Aorta/releases/download/v0.3.0/Aorta-Logo.zip)

Corey Rodems confirmed ownership of the Aorta icon and logo and authorized
their use in Sinus and Serum IDE under the existing [brand policy](TRADEMARKS.md).
The two artwork archives contain images only and provide no separate artwork
license. The Aorta software carries the MIT License.
[Aorta software license](https://github.com/CoreyRo/Aorta/blob/v0.3.0/LICENSE)

## Bundled fonts

These fonts are distributed under the SIL Open Font License 1.1. Each link
opens the complete copyright and license notice for the bundled font.

| Family | Notice |
| --- | --- |
| Montserrat | [Montserrat project authors](fonts/google/Montserrat/OFL.txt) |
| Kripa | [Kripa project authors](fonts/google/Kripa/OFL.txt) |
| Fira Code | [Fira Code project authors](fonts/google/FiraCode/OFL.txt) |
| Fira Mono | [Fira Mono project authors](fonts/google/FiraMono/OFL.txt) |

## Material Dark+

The built-in palette adapts interface and syntax colors from
[MaterialDarkPlus 0.0.1](https://github.com/SteveSevetS/materialdarkplus) by SteveSevetS.

MIT License

Copyright (c) 2019 Stefano Golzio

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Optional integrations

Nerd Fonts, additional Google Fonts, plugins, provider tools, language servers
and debuggers installed by the user have separate terms. Check their publishers’
licenses before distributing any of them.
