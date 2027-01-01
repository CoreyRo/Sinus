"""Preview a reviewed Blood compiler and publish only the exact approved diff."""
import base64
import hashlib
import html
import json
import os
import re
import subprocess
import sys
from pathlib import Path

# Add releases only after reviewing the canonical Linux x86_64 asset digest.
REVIEWED = {
    "0.0.30": "634709a5df3dcea0b6922ad6d48c426cfe92987f1457c4a13e678ab4915cf1ab",
}
VERSION = r"(?:0|[1-9][0-9]{0,8})(?:\.(?:0|[1-9][0-9]{0,8})){2}"
MAX_PATCH = 48_000


def run(*args, data=None):
    return subprocess.run(args, input=data, stdout=subprocess.PIPE, check=True).stdout


def api(path, payload=None):
    args = ["gh", "api", path]
    if payload is not None:
        args += ["--method", "POST", "--input", "-"]
    return json.loads(run(*args, data=json.dumps(payload).encode() if payload is not None else None))


def output(name, value):
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
        print(f"{name}={value}", file=stream)


def summary(message):
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as stream:
        print(message, file=stream)


def pin(text):
    pins = re.findall(r'\btoolchain\s*:\s*"(' + VERSION + ')"', text)
    if len(pins) != 1:
        raise ValueError("Expected one exact workspace toolchain pin")
    return pins[0]


def newer(current, release):
    tag = release["tag_name"]
    if release["draft"] or release["prerelease"] or not re.fullmatch("v" + VERSION, tag):
        return None
    target = tag[1:]
    numbers = lambda value: tuple(map(int, value.split(".")))
    return target if numbers(target) > numbers(current) else None


def detect():
    current = pin(Path("workspace.blood").read_text())
    target = newer(current, api("repos/anomalyco/blood/releases/latest"))
    if not target:
        summary(f"No newer stable Blood release for {current}.")
        return
    summary(f"Blood {current} → {target}.")
    if target not in REVIEWED:
        summary("Review the canonical Linux compiler digest before enabling its migration preview.")
        return
    output("current", current)
    output("target", target)
    output("digest", REVIEWED[target])


def changed_paths(staged=False):
    options = ["--cached"] if staged else []
    raw = run("git", "diff", *options, "--raw", "--no-renames", "-z", "HEAD")
    entries = raw.split(b"\0")[:-1]
    paths = []
    for meta, path in zip(entries[::2], entries[1::2]):
        if not re.fullmatch(rb":100644 100644 [0-9a-f]+ [0-9a-f]+ M", meta):
            raise ValueError("Manual review required for added, removed, or executable files")
        name = path.decode("ascii")
        if not re.fullmatch(r"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.blood", name):
            raise ValueError("Manual review required for changes outside tracked Blood source files")
        paths.append(name)
    if run("git", "ls-files", "--others", "--exclude-standard"):
        raise ValueError("Manual review required for newly generated files")
    return paths


def validate_target(target):
    if target not in REVIEWED:
        raise ValueError("Compiler is outside the reviewed release list")
    if pin(Path("workspace.blood").read_text()) != target:
        raise ValueError("Compiler rewrite did not produce the expected workspace pin")


def preview():
    target = os.environ["TARGET"]
    validate_target(target)
    paths = changed_paths()
    if "workspace.blood" not in paths:
        raise ValueError("Missing workspace migration")
    patch = run("git", "diff", "--full-index", "--no-renames", "--no-color", "--no-ext-diff",
                "--no-textconv", "HEAD", "--")
    if len(patch) > MAX_PATCH:
        raise ValueError("Migration exceeds the automatic review limit")
    digest = hashlib.sha256(patch).hexdigest()
    summary(f"Review the migration for commit `{os.environ['GITHUB_SHA']}` "
            f"before dispatching with digest `{digest}`.\n\n"
            f"<pre>{html.escape(patch.decode('utf-8'))}</pre>")
    output("digest", digest)
    output("patch", base64.b64encode(patch).decode())


def publish():
    repo = os.environ["GITHUB_REPOSITORY"]
    root = f"repos/{repo}"
    base = os.environ["GITHUB_SHA"]
    target = os.environ["TARGET"]
    patch = base64.b64decode(os.environ["PATCH"], validate=True)
    if not patch or len(patch) > MAX_PATCH or hashlib.sha256(patch).hexdigest() != os.environ["APPROVED"]:
        raise ValueError("Patch differs from the reviewed digest")
    if base != api(root + "/git/ref/heads/main")["object"]["sha"]:
        raise ValueError("Main advanced. Preview its migration again.")
    run("git", "apply", "--index", "--whitespace=nowarn", "-", data=patch)
    validate_target(target)
    paths = changed_paths(staged=True)
    if "workspace.blood" not in paths:
        raise ValueError("Missing workspace migration")
    branch = "blood-upgrade/v" + target
    owner = repo.split("/")[0]
    pulls = api(f"{root}/pulls?state=all&base=main&head={owner}:{branch}")
    if pulls:
        summary("A pull request already exists or was previously closed for this release.")
        return
    parent = api(f"{root}/git/commits/{base}")
    tree = [{"path": name, "mode": "100644", "type": "blob",
             "content": run("git", "show", ":" + name).decode("utf-8")} for name in paths]
    tree_sha = api(root + "/git/trees", {"base_tree": parent["tree"]["sha"], "tree": tree})["sha"]
    refs = api(f"{root}/git/matching-refs/heads/{branch}")
    existing = next((ref for ref in refs if ref["ref"] == "refs/heads/" + branch), None)
    if existing:
        commit = api(f"{root}/git/commits/{existing['object']['sha']}")
        if commit["tree"]["sha"] != tree_sha or [p["sha"] for p in commit["parents"]] != [base]:
            raise ValueError("Existing branch differs from the approved draft")
    else:
        commit = api(root + "/git/commits", {"message": f"Preview Blood {target} compiler rewrite",
                     "tree": tree_sha, "parents": [base]})
        api(root + "/git/refs", {"ref": "refs/heads/" + branch, "sha": commit["sha"]})
    body = (f"Compiler-generated Blood {target} migration preview. Compatibility is unverified. "
            "Review package locks, compiler downloads and digests, vendored code, and platform pins. "
            "Run the complete native suites documented in docs/blood-upgrades.md on the final commit.")
    pr = api(root + "/pulls", {"base": "main", "head": branch, "draft": True,
             "title": f"Review Blood {target} migration", "body": body})
    summary(f"Opened draft PR #{int(pr['number'])}.")


if __name__ == "__main__":
    {"detect": detect, "preview": preview, "publish": publish}[sys.argv[1]]()
