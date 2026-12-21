"""Shared test isolation for process-local API state."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import main


@pytest.fixture(autouse=True)
def isolate_ai_rate_limit_state():
    """Keep one test's simulated AI traffic from throttling another test."""
    main.ai_request_times.clear()
    yield
    main.ai_request_times.clear()
