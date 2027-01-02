#!/usr/bin/env python3
"""Allocate a disposable Supabase identity and free TCP ports for a CI attempt."""
from contextlib import ExitStack
from pathlib import Path
import os
import re
import socket
import sys

PROJECT = re.compile(r'(?m)^([ \t]*"project_id"[ \t]*:[ \t]*)"[^"\n]+"')
PORT = re.compile(r'(?m)^([ \t]*"(?:port|[a-z_]+_port)"[ \t]*:[ \t]*)\d+(?=[ \t]*(?:,|$))')
CI_PROJECT = re.compile(r"openflow-ci-\d+-\d+-[12]\Z")


def isolate_config(source: str, project_id: str) -> str:
    if not CI_PROJECT.fullmatch(project_id):
        raise ValueError("Expected a unique OpenFlow CI project ID")
    config, count = PROJECT.subn(lambda m: m[1] + '"' + project_id + '"', source)
    if count != 1:
        raise ValueError("Expected exactly one project_id in Supabase config")
    with ExitStack() as sockets:
        def replace_port(match):
            listener = sockets.enter_context(socket.socket(socket.AF_INET, socket.SOCK_STREAM))
            listener.bind(("0.0.0.0", 0))
            return match[1] + str(listener.getsockname()[1])

        config, count = PORT.subn(replace_port, config)
        if count < 2:
            raise ValueError("Expected configured Supabase service and database ports")
        return config


def main():
    if os.getenv("GITHUB_ACTIONS") != "true" or len(sys.argv) != 2:
        raise SystemExit("Only use this script in GitHub Actions with an explicit CI project ID")
    path = Path("supabase/config.jsonc")
    path.write_text(isolate_config(path.read_text(encoding="utf-8"), sys.argv[1]), encoding="utf-8")


if __name__ == "__main__":
    main()
