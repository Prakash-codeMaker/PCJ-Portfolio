from __future__ import annotations

import math
import threading
from collections import defaultdict, deque
from typing import Any


class RuntimeMetrics:
    """Bounded, in-process operational metrics for the local reference demo.

    This is not durable production telemetry. It records counts and latency samples,
    never customer message bodies or account identifiers.
    """

    def __init__(self, max_samples: int = 2000) -> None:
        self._lock = threading.RLock()
        self._counters: dict[str, int] = defaultdict(int)
        self._samples: dict[str, deque[float]] = defaultdict(lambda: deque(maxlen=max_samples))
        self._outcomes: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))

    def increment(self, name: str, amount: int = 1) -> None:
        with self._lock:
            self._counters[name] += int(amount)

    def observe(self, name: str, duration_ms: float, outcome: str = "ok") -> None:
        value = max(0.0, float(duration_ms))
        with self._lock:
            self._samples[name].append(value)
            self._outcomes[name][outcome] += 1
            self._counters[f"{name}.count"] += 1
            if outcome != "ok":
                self._counters[f"{name}.non_ok"] += 1

    @staticmethod
    def _percentile(values: list[float], p: float) -> float | None:
        if not values:
            return None
        ordered = sorted(values)
        rank = max(0, min(len(ordered) - 1, math.ceil(p * len(ordered)) - 1))
        return round(ordered[rank], 2)

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            services = {}
            for name, sample_deque in self._samples.items():
                values = list(sample_deque)
                services[name] = {
                    "sample_count": len(values),
                    "outcomes": dict(self._outcomes[name]),
                    "latency_ms": {
                        "p50": self._percentile(values, 0.50),
                        "p95": self._percentile(values, 0.95),
                        "max": round(max(values), 2) if values else None,
                    },
                }
            return {
                "scope": "process_local_bounded_samples",
                "services": services,
                "counters": dict(self._counters),
                "privacy": "No raw messages, subscriber identifiers, phone numbers or credentials are recorded in metrics.",
            }
