#!/usr/bin/python3
"""Exercise saved provider routes through a packaged Sinus on a private Xvfb display."""
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile
import time


PROMPT = "synthetic-route-prompt"
ANSWER = "synthetic-route-answer"
PRIVATE = "private-fixture-marker"
NAMES = {"Codex": "codex", "Claude": "claude", "Cursor": "cursor-agent", "Grok": "grok"}
PROBES = {"Codex": ["login", "status"], "Claude": ["auth", "status", "--json"],
          "Cursor": ["status"], "Grok": ["whoami", "--format", "json"]}


def cli_fixture():
    name, args = Path(sys.argv[0]).name, sys.argv[1:]
    agent = next(key for key, value in NAMES.items() if value == name)
    with open(os.environ["ROUTE_TRACE"], "a", encoding="utf-8") as stream:
        stream.write(json.dumps([agent, args]) + "\n")
    if args == PROBES[agent]:
        if os.environ["ROUTE_PROBE"] == "error":
            print(PRIVATE, file=sys.stderr)
            return 1
        if agent == "Codex":
            print("Logged in using ChatGPT", file=sys.stderr)
        elif agent == "Claude":
            print(json.dumps({"loggedIn": True, "apiProvider": "firstParty",
                              "authMethod": "claude.ai", "subscriptionType": "pro"}))
        elif agent == "Cursor":
            print("Logged in as fixture@example.invalid")
        else:
            print('{"status":"authenticated","isAuthenticated":true,"hasAccessToken":true,"hasRefreshToken":true}')
        return 0
    if any(PROMPT in arg for arg in args):
        if agent == "Codex":
            print(json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": ANSWER}}))
        elif agent == "Grok":
            print(json.dumps({"type": "result", "text": ANSWER, "sessionId": "synthetic-session"}))
        else:
            print(json.dumps({"type": "result", "subtype": "success", "is_error": False,
                              "result": ANSWER, "session_id": "synthetic-session"}))
        return 0
    return 2


def wait_until(check, description, timeout=15):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        result = check()
        if result:
            return result
        time.sleep(0.1)
    raise AssertionError("Timed out waiting for " + description)


def smoke(binary, display, root, case, agent, route, probe, extra, expected, blocked, fork=False):
    folder = root / case
    folder.mkdir()
    project = folder / "project"
    project.mkdir()
    profile_dir = folder / "data" / "pulse"
    profile_dir.mkdir(parents=True)
    (profile_dir / "agreement.txt").write_text("sinus-agpl-3.0-v1")
    profile = profile_dir / "pulse-history.json"
    rooms = [{"id": 1, "title": "Route fixture", "target": agent, "enabled": [agent],
              "workspace": str(project), "draft": PROMPT, "auth_routes": [{"agent": agent, "route": route}]}]
    profile.write_text(json.dumps({"rooms": rooms, "preferences": {"width": 1100, "height": 740}}))
    trace = folder / "trace.jsonl"
    trace.touch()
    env = {"DISPLAY": display, "HOME": str(folder), "XDG_DATA_HOME": str(folder / "data"),
           "XDG_RUNTIME_DIR": str(folder), "CODEX_HOME": str(folder / "codex"),
           "PATH": str(root / "bin") + ":/usr/bin:/bin", "ROUTE_TRACE": str(trace),
           "ROUTE_PROBE": probe, **extra}

    def xdo(*args):
        return subprocess.check_output(["xdotool", *map(str, args)], env=env, text=True, timeout=20).strip()

    def answer():
        state = json.loads(profile.read_text())
        return next((entry for entry in reversed(state["rooms"][-1].get("log", []))
                     if entry["author"] == agent), None)

    with (folder / "app.log").open("w") as log:
        process = subprocess.Popen([str(binary)], cwd=project, env=env, stdout=log, stderr=log)
        try:
            window = xdo("search", "--sync", "--onlyvisible", "--name", "^Sinus$").splitlines()[0]
            # The Saved window size sets dialog geometry. Target the Send button,
            # then wait on the actual persisted reply rather than screen timing.
            assert "1100x740" in xdo("getwindowgeometry", window)
            time.sleep(0.5)
            if fork:
                # Threads, thread actions, Fork. The persisted child is the
                # readiness signal for subsequent input in its empty composer.
                # Fork now follows Rename on the left. A native scene test
                # verifies this hit at the 1100x740 fixture size.
                for x, y in [(62, 183), (1047, 293), (132, 340)]:
                    xdo("mousemove", "--window", window, x, y, "click", "1")
                    time.sleep(0.15)
                wait_until(lambda: len(json.loads(profile.read_text())["rooms"]) == 2, "saved fork")
                xdo("windowfocus", window, "mousemove", "--window", window, 475, 613, "click", "1")
                xdo("type", PROMPT)
            xdo("mousemove", "--window", window, 995, 665, "click", "1")
            reply = wait_until(answer, case + " persisted reply")
            assert bool(reply["failed"]) == blocked and expected in reply["text"], (case, reply)
            assert not reply["demo"], (case, reply)
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
    calls = [json.loads(line) for line in trace.read_text().splitlines()]
    # Startup can query model lists/help. Only credential probes and turns matter.
    operations = [(tool, args) for tool, args in calls
                  if args == PROBES[tool] or any(PROMPT in arg for arg in args)]
    wanted = [] if probe == "none" else [(agent, PROBES[agent])]
    if blocked:
        assert operations == wanted, (case, operations)
    else:
        assert operations[:-1] == wanted and operations[-1][0] == agent, (case, operations)
        args = operations[-1][1]
        assert any(PROMPT in arg for arg in args), (case, operations)
        if agent == "Codex":
            assert 'model_provider="openai"' in args
    assert PRIVATE not in trace.read_text() and PRIVATE not in (folder / "app.log").read_text()
    assert all(PRIVATE.encode() not in f.read_bytes() for f in profile_dir.rglob("*") if f.is_file())
    saved = json.loads(profile.read_text())["rooms"]
    assert all(room["auth_routes"] == rooms[0]["auth_routes"] for room in saved)
    if fork:
        assert saved[1]["parent_id"] == saved[0]["id"] and not saved[0]["log"]
    print("PASS", case, flush=True)


def main():
    binary = Path(sys.argv[1]).resolve(strict=True)
    if any(name != "lo" for _, name in socket.if_nameindex()):
        raise SystemExit("Run in a network-isolated Linux container or network namespace.")
    with tempfile.TemporaryDirectory(prefix="sinus-route-") as directory:
        root = Path(directory)
        (root / "bin").mkdir()
        fixture = root / "bin" / "provider-fixture"
        shutil.copyfile(__file__, fixture)
        fixture.chmod(0o700)
        for name in NAMES.values():
            (root / "bin" / name).symlink_to(fixture)
        server = subprocess.Popen(["Xvfb", "-displayfd", "1", "-screen", "0", "1600x1000x24",
                                   "-nolisten", "tcp", "-noreset"], stdout=subprocess.PIPE,
                                  stderr=subprocess.DEVNULL, text=True)
        try:
            number = server.stdout.readline().strip()
            assert number.isdigit(), "Xvfb failed to allocate an isolated display"
            cases = [
                ("codex-subscription", "Codex", "login", "ok", {}, ANSWER, False),
                ("codex-api-override", "Codex", "api", "ok", {"CODEX_API_KEY": PRIVATE}, ANSWER, False),
                ("forked-api-mismatch", "Codex", "api", "ok", {}, "differs", True, True),
                ("codex-account-mismatch", "Codex", "api", "ok", {}, "differs", True),
                ("codex-broken-status", "Codex", "login", "error", {}, "Could not verify", True),
                ("codex-federated-key", "Codex", "api", "none",
                 {"OPENAI_IDENTITY_TOKEN_FILE": PRIVATE, "CODEX_API_KEY": PRIVATE}, "workload identity", True),
                ("claude-subscription", "Claude", "login", "ok", {}, ANSWER, False),
                ("claude-api-override", "Claude", "login", "none", {"ANTHROPIC_API_KEY": PRIVATE}, "API key", True),
                ("cursor-login", "Cursor", "login", "ok", {}, ANSWER, False),
                ("cursor-broken-status", "Cursor", "login", "error", {}, "verified", True),
                ("grok-override", "Grok", "login-unverified", "none", {"XAI_API_KEY": PRIVATE}, "override", True),
                ("grok-direct-missing-key", "Grok", "api", "none", {}, "valid XAI_API_KEY", True),
            ]
            for case in cases:
                smoke(binary, ":" + number, root, *case)
        finally:
            server.terminate()
            server.wait(timeout=10)


if __name__ == "__main__":
    if Path(sys.argv[0]).name in NAMES.values():
        sys.exit(cli_fixture())
    main()
