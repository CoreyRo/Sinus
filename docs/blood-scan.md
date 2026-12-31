# Sinus source scan

[Blood Scanner 0.17.0](https://github.com/hashgraph-online/blood-scanner/releases/tag/v0.17.0) gave [this Sinus revision](https://github.com/CoreyRo/Sinus/commit/73a66fad3fcf63c947a136f3f4ec4f9421a6521d) **86/100 (B)** with a **clear** gate. This local scan used the default profile and ruleset 2.7.0. The README badge records this scan. A hosted catalog scan may use different rules or release history.

The scanner completed all required checks. It inspected 566 of 586 files (96%) and skipped 14 binary files, five non-text files and one large image. None of those skips affected required coverage.

| Severity | Findings |
| --- | ---: |
| Critical | 0 |
| High | 0 |
| Medium | 48 |
| Low | 8 |
| Informational | 0 |

The findings cover process execution, native calls and dependencies, and cryptography use. Eight low-severity findings came from tests. The scanner rated confidence as medium because native code can operate outside Blood’s permission checks. Review the [security guidance](../SECURITY.md) before using Sinus with a project or a provider.

## Repeat the scan

On Linux x86-64, run these commands from the Sinus repository with GitHub CLI installed. They export the scanned revision to a new temporary directory. The checksum comes from [Awesome Blood’s pinned release file](https://github.com/hashgraph-online/awesome-blood/blob/a0a187d721e1c6dbf04f9c53956e2bcb807e86cf/.github/actions/blood-scanner/scanner-release.json).

~~~bash
set -euo pipefail
work=$(mktemp -d)
mkdir "$work/source"
git archive 73a66fad3fcf63c947a136f3f4ec4f9421a6521d | tar -x -C "$work/source"
cd "$work"
gh release download v0.17.0 --repo hashgraph-online/blood-scanner \
  --pattern blood-scanner-linux-x86_64 --output blood-scanner
echo '905da3e829519e92d0d50a439f1e8b84902f435b7d393b22f9336243b96c6b0d  blood-scanner' | sha256sum -c -
chmod +x blood-scanner
./blood-scanner scan ./source --profile default --fail-on-severity high --format json > report.json
~~~

Keep the full report local. It can include paths and excerpts from source files. See the [scanner guide](https://github.com/hashgraph-online/awesome-blood/blob/main/SCANNER_GUIDE.md) for how the score and gate work.
