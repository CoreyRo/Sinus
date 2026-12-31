# Sinus source scan

[Blood Scanner 0.17.0](https://github.com/hashgraph-online/blood-scanner/releases/tag/v0.17.0) gave [Sinus commit 3564e111](https://github.com/CoreyRo/Sinus/commit/3564e1111bfce27cfb377eb687abbab1e5811608) **92/100 (A)** with a **clear** gate and medium confidence. The README grade records this local scan. The adjacent [GitHub Actions badge](https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml) tracks the scan on `main`.

The scanner completed all required checks. It inspected 570 of 590 files (96%) and skipped 14 binary files, five non-text files and one large file. The scan used the default profile and ruleset 2.7.0. Its tree digest was `sha256:0d884c3fa9dfa86de4e8ef403763206324a213914ae1daf9b7529acddf68d7a4`.

| Severity | Findings |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 42 |
| Low | 5 |
| Informational | 0 |

The scanner flagged 36 places that start processes, three dependencies with native permissions and three uses of cryptography. All five low-severity findings came from tests. Native code can operate outside Blood’s permission checks. Review the [security guidance](../SECURITY.md) before using Sinus with a project or a provider.

## Repeat the scan

On Linux x86-64, run these commands from the Sinus repository with GitHub CLI installed. They export the scanned revision to a new temporary directory. The checksum comes from [Awesome Blood’s pinned release file](https://github.com/hashgraph-online/awesome-blood/blob/a0a187d721e1c6dbf04f9c53956e2bcb807e86cf/.github/actions/blood-scanner/scanner-release.json).

~~~bash
set -euo pipefail
work=$(mktemp -d)
mkdir "$work/source"
git archive 3564e1111bfce27cfb377eb687abbab1e5811608 | tar -x -C "$work/source"
cd "$work"
gh release download v0.17.0 --repo hashgraph-online/blood-scanner \
  --pattern blood-scanner-linux-x86_64 --output blood-scanner
echo '905da3e829519e92d0d50a439f1e8b84902f435b7d393b22f9336243b96c6b0d  blood-scanner' | sha256sum -c -
chmod +x blood-scanner
./blood-scanner scan ./source --profile default --fail-on-severity high --format json > report.json
~~~

Keep the full report local. It can include paths and excerpts from source files. See the [scanner guide](https://github.com/hashgraph-online/awesome-blood/blob/main/SCANNER_GUIDE.md) for how the score and gate work.
