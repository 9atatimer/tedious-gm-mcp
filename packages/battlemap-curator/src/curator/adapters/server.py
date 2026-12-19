"""The local MTPLX server: start it, ask it, stop it.

MTPLX serves Qwen4-35B-A3B on :8020 (ComfyUI holds :8000). Thinking is off
through the chat template, and temperature is 0, as in the metal-racetrack
battlemap eval (tds-utils PR#967).
"""

import json
import os
import signal
import subprocess
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

MODEL = "Youssofal/Qwen4-35B-A3B-MTPLX-Optimized-Speed-FP16"
BASE = "http://127.0.0.1:8020/v1"


@dataclass
class Server:
    log_path: Path
    model: str = MODEL
    base_url: str = BASE
    # How the client waits between polls and retries: real time by default,
    # a recorder in a test.
    wait: Callable[[float], None] = field(default=time.sleep, repr=False)
    _proc: subprocess.Popen[bytes] | None = field(default=None, repr=False)

    def start(self, ready_timeout: float = 900.0) -> None:
        """Start MTPLX unless one already answers, and wait until it does."""
        if _answers(f"{self.base_url}/models"):
            return
        self.log_path.parent.mkdir(parents=True, exist_ok=True)
        log = open(self.log_path, "ab")  # noqa: SIM115
        self._proc = subprocess.Popen(
            ["mtplx", "serve", "--model", self.model, "--port", "8020", "--yes"],
            stdout=log,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )
        deadline = time.monotonic() + ready_timeout
        while time.monotonic() < deadline:
            if self._proc.poll() is not None:
                raise RuntimeError(f"mtplx exited; see {self.log_path}")
            if _answers(f"{self.base_url}/models"):
                return
            self.wait(2.0)
        raise TimeoutError(f"mtplx did not answer within {ready_timeout}s")

    def stop(self) -> None:
        """Stop the server this object started; leave one it found running."""
        if self._proc and self._proc.poll() is None:
            os.killpg(self._proc.pid, signal.SIGTERM)
            try:
                self._proc.wait(timeout=60)
            except subprocess.TimeoutExpired:
                os.killpg(self._proc.pid, signal.SIGKILL)
                self._proc.wait()

    def ask(self, content: list[dict[str, Any]], max_tokens: int = 2048) -> str:
        payload = {
            "model": self.model,
            "messages": [{"role": "user", "content": content}],
            "temperature": 0,
            "max_tokens": max_tokens,
            "chat_template_kwargs": {"enable_thinking": False},
        }
        req = urllib.request.Request(
            f"{self.base_url}/chat/completions",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
        )
        # MTPLX answers 507 when its memory guard refuses a request under
        # system memory pressure; that passes, so wait and ask again.
        for attempt in range(6):
            try:
                with urllib.request.urlopen(req, timeout=600) as resp:
                    body = json.loads(resp.read())
                return str(body["choices"][0]["message"].get("content") or "")
            except urllib.error.HTTPError as exc:
                if exc.code != 507 or attempt == 5:
                    raise
                self.wait(30 * (attempt + 1))
        raise AssertionError("unreachable")


def _answers(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=5) as resp:
            return bool(resp.status == 200)
    except (urllib.error.URLError, ConnectionError, TimeoutError):
        return False
