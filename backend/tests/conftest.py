"""Shared test isolation for process-local API state."""

import pytest

import main


@pytest.fixture(autouse=True)
def isolate_ai_rate_limit_state():
    """Keep one test's simulated AI traffic from throttling another test."""
    main.ai_request_times.clear()
    yield
    main.ai_request_times.clear()
