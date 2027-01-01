# Reviewing a Blood upgrade

The **Preview Blood upgrades** workflow checks the canonical Blood repository every Tuesday and on manual dispatch from `main`. Its summary reports whether a newer stable release exists. Before a newly discovered compiler can run, a maintainer reviews its Linux x86_64 release asset and adds the SHA-256 digest to `.github/scripts/blood_upgrade.py`. The current reviewed target is [Blood v0.0.30](https://github.com/anomalyco/blood/releases/tag/v0.0.30).

The read-only Linux job verifies the compiler archive, runs `blood rewrite` in preview and apply modes on a disposable checkout, then prints the diff and its SHA-256 digest. It accepts updates to existing regular Blood files up to 48,000 bytes of diff. Review other changes manually. The Windows compiler currently reports that rewrite requires Linux or macOS.

## Opening the draft

1. Read the entire diff in the run summary. Review upstream release notes, lockfiles, affected packages and native dependencies. A release with no source migration can produce only a workspace pin change.
2. Discuss enabling draft publication with the repository owner. Publishing requires Actions to be allowed to create PRs and the repository variable `BLOOD_UPGRADE_DRAFTS` to equal `enabled`. Detection and preview work with the variable unset.
3. Dispatch **Preview Blood upgrades** on `main` with the reviewed main commit SHA and exact approved patch digest. The workflow repeats the preview and writes only if both values match. A separate runner creates a dedicated branch and draft PR through the GitHub API. An existing or closed PR for the release ends publication. An interrupted run can reuse a branch with the exact expected parent and tree.
4. Review the draft, update the remaining platform pins and digest checks, and run the project's full verification on the final revision. A PR created with `GITHUB_TOKEN` may require approval to start CI. Check the exact PR head, dispatch the verification workflows explicitly when needed, and record the results before merging manually.

Run the complete Windows and Linux build workflows, including offline runner fixtures, scanner gates, patched native host build, Aorta finish with positive test counts on Windows, Linux tests, packaging and installer smoke checks. Rebase host patches and recheck pinned source hashes, the vendored Serum package and graphics dependencies.

## Upstream action review

[Freshblood revision 7524b2a](https://github.com/Thorx373/freshblood/tree/7524b2aac681d416b41aec6f0ab9c3d3d274ae65) downloads and executes a tag-addressed installer, uses generic project checks that allow zero tests, and can force-update an existing update branch. Its supported runners are Linux and Apple Silicon macOS. This repository pins the compiler archive, isolates the rewrite from publication credentials, and keeps its native verification workflows as the compatibility gates.
