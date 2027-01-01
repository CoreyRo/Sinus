# Sinus source scan

[Blood Scanner 0.20.2](https://github.com/hashgraph-online/blood-scanner/releases/tag/v0.20.2) gave [Sinus commit 83661902](https://github.com/CoreyRo/Sinus/commit/83661902a0dd96c18e78ed49621167d8e3ea98e1) **93/100 (A)** with a **clear** gate and medium confidence. The README grade records this local scan. The adjacent [GitHub Actions badge](https://github.com/CoreyRo/Sinus/actions/workflows/blood-scan.yml) tracks the scan on `main`.

The scanner completed all required checks. It inspected 670 of 690 files (97%) and skipped 14 binary files, five non-text files and one large file. The scan used the default profile and ruleset 2.9.0. Its tree digest was `sha256:b2491e889e7bb40288a67e2d821fb9d6af2882aac3995eab44eb142f972576a8`.

| Severity | Findings |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 58 |
| Low | 7 |
| Informational | 0 |

The findings covered 46 process launches, three dependencies with native permissions, one shell wrapper and 15 uses of cryptography. Native code can operate outside Blood’s permission checks. Review the [security guidance](../SECURITY.md) before using Sinus with a project or a provider.

## Repeat the scan

On Linux x86-64, run these commands from the Sinus repository with GitHub CLI installed. They export the scanned revision to a new temporary directory. The checksum comes from [scanner release manifest](https://github.com/hashgraph-online/blood-scanner/blob/a2c68f07bcdee331dccb0f0f775c4a44af667569/scanner-release.json).

~~~bash
set -euo pipefail
work=$(mktemp -d)
mkdir "$work/source"
git archive 83661902a0dd96c18e78ed49621167d8e3ea98e1 | tar -x -C "$work/source"
cd "$work"
gh release download v0.20.2 --repo hashgraph-online/blood-scanner \
  --pattern blood-scanner-linux-x86_64 --output blood-scanner
echo '4ed9dc6b03c88496964c24e12078ae9400be73bc483f4da3c7c0b6dd24a9aa89  blood-scanner' | sha256sum -c -
chmod +x blood-scanner
./blood-scanner scan ./source --profile default --min-score 90 --fail-on-severity high --format json > report.json
~~~

Keep the full report local. It can include paths and excerpts from source files. See the [scanner guide](https://github.com/hashgraph-online/awesome-blood/blob/main/SCANNER_GUIDE.md) for how the score and gate work.
