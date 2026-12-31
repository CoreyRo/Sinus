# Reporting a security issue in Sinus or Serum

Use **Security → Report a vulnerability** on the official repository if enabled. If that option is unavailable, request a private contact method without disclosing the issue. Keep reproduction details out of public issues, pull requests and chat transcripts.

Include the version or commit, operating system, affected feature, expected result and smallest reproduction you can share. Use a disposable project with synthetic data. Remove access tokens, private paths, account identifiers, provider responses and personal material from logs and images. Do not attach your profile, credential store or a real workspace.

## What to review

* Report unexpected access to files, microphone recordings or provider credentials, actions outside a confirmed scope, and installer or update integrity problems.
* Local agents, terminals and trusted extension commands can run processes with your user permissions. A Git worktree separates changes. It provides no operating system isolation.
* If a credential may have been disclosed, revoke it with its issuer before sending a report. Keep the original evidence private.

The current source tree is the active development target. Reproduce on a newer build only when doing so is safe.
