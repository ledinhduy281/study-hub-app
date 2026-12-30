#!/usr/bin/env python3
"""Creates (if needed) GCP Dataform repo `studyhub-warehouse`, workspace `main`,
and uploads all local SQLX/JS/YAML/JSON files from gcp/dataform/."""
import base64
import json
import os
import subprocess
import sys
from pathlib import Path
import urllib.request
import urllib.error

PROJECT = os.environ.get("GCP_PROJECT_ID", "erudite-skill-273102")
LOCATION = os.environ.get("GCP_REGION", "us-central1")
REPO_ID = os.environ.get("DATAFORM_REPO_ID", "studyhub-warehouse")
WORKSPACE_ID = os.environ.get("DATAFORM_WORKSPACE_ID", "studyhub-prod")
ROOT = Path(__file__).resolve().parent.parent / "dataform"

API_BASE = f"https://dataform.googleapis.com/v1beta1/projects/{PROJECT}/locations/{LOCATION}"


def get_token() -> str:
    env = os.environ.copy()
    env["CLOUDSDK_METRICS_ENVIRONMENT"] = (
        env.get("CLOUDSDK_METRICS_ENVIRONMENT", "") + " datacloud.antigravity"
    ).strip()
    return subprocess.check_output(
        ["gcloud", "auth", "print-access-token"], text=True, env=env
    ).strip()


def api_call(method: str, url: str, token: str, body=None, allow_409=False, allow_404=False):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "x-goog-user-project": PROJECT,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        if allow_409 and e.code == 409:
            return None
        if allow_404 and e.code == 404:
            return None
        detail = e.read().decode("utf-8", errors="ignore")
        print(f"ERROR {method} {url} -> {e.code}: {detail}", file=sys.stderr)
        raise


def main():
    token = get_token()
    repo_url = f"{API_BASE}/repositories/{REPO_ID}"
    if api_call("GET", repo_url, token, allow_404=True) is None:
        print(f"Creating Dataform repository {REPO_ID}...")
        api_call(
            "POST",
            f"{API_BASE}/repositories?repositoryId={REPO_ID}",
            token,
            body={"labels": {"app": "studyhub", "datacloud": "antigravity"}},
        )
    else:
        print(f"Dataform repository {REPO_ID} already exists.")

    ws_url = f"{repo_url}/workspaces/{WORKSPACE_ID}"
    if api_call("GET", ws_url, token, allow_404=True) is None:
        print(f"Creating Dataform workspace {WORKSPACE_ID}...")
        api_call("POST", f"{repo_url}/workspaces?workspaceId={WORKSPACE_ID}", token, body={})
    else:
        print(f"Dataform workspace {WORKSPACE_ID} already exists.")

    # Upload all pipeline files (skip node_modules and lockfiles)
    count = 0
    for path in sorted(ROOT.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT).as_posix()
        if rel.startswith("node_modules/") or rel.startswith(".") or rel == "package-lock.json":
            continue
        content = base64.b64encode(path.read_bytes()).decode("ascii")
        api_call(
            "POST",
            f"{ws_url}:writeFile",
            token,
            body={"path": rel, "contents": content},
        )
        print(f"  uploaded: {rel}")
        count += 1

    # Verify compilation via Dataform API
    comp = api_call(
        "POST",
        f"{repo_url}/compilationResults",
        token,
        body={"workspace": f"projects/{PROJECT}/locations/{LOCATION}/repositories/{REPO_ID}/workspaces/{WORKSPACE_ID}"},
    )
    errs = comp.get("compilationErrors", [])
    print(f"Uploaded {count} files. CompilationResult: {comp.get('name')} | errors={len(errs)}")
    if errs:
        print(json.dumps(errs, indent=2), file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
