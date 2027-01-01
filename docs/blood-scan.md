# Sinus source scan

[Blood Scanner 0.19.0](https://github.com/hashgraph-online/blood-scanner/releases/tag/v0.19.0) gave [Sinus commit 983ea647](https://github.com/CoreyRo/Sinus/commit/983ea647cb5e395106a310431b12d8c42acdc0ef) **93/100 (A)** with a **clear** gate and medium confidence. The README grade records this local scan. The adjacent [GitHub Actions badge](https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml) tracks the scan on `main`.

The scanner completed all required checks. It inspected 571 of 591 files (96%) and skipped 14 binary files, five non-text files and one large file. The scan used the default profile and ruleset 2.9.0. Its tree digest was `sha256:3a96e30c84fdaac79be8d23dc342786e0fb32accd9bbd51fdc53ce35b58ae1a6`.

| Severity | Findings |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 42 |
| Low | 5 |
| Informational | 0 |

The findings covered 40 process launches, three dependencies with native permissions, one shell wrapper and three uses of cryptography. Native code can operate outside Blood’s permission checks. Review the [security guidance](../SECURITY.md) before using Sinus with a project or a provider.

## Repeat the scan

On Linux x86-64, run these commands from the Sinus repository with GitHub CLI installed. They export the scanned revision to a new temporary directory. The checksum comes from [scanner release manifest](https://github.com/hashgraph-online/blood-scanner/blob/action-v0.19.0/scanner-release.json).

~~~bash
set -euo pipefail
work=$(mktemp -d)
mkdir "$work/source"
git archive 983ea647cb5e395106a310431b12d8c42acdc0ef | tar -x -C "$work/source"
cd "$work"
gh release download v0.19.0 --repo hashgraph-online/blood-scanner \
  --pattern blood-scanner-linux-x86_64 --output blood-scanner
echo 'd9bc2eb4d8fe52df0425fff0ac9dee65c7c9a5022612ac961c61a0935d8ef31e  blood-scanner' | sha256sum -c -
chmod +x blood-scanner
./blood-scanner scan ./source --profile default --min-score 90 --fail-on-severity high --format json > report.json
~~~

Keep the full report local. It can include paths and excerpts from source files. See the [scanner guide](https://github.com/hashgraph-online/awesome-blood/blob/main/SCANNER_GUIDE.md) for how the score and gate work.
