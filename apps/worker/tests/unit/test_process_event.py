from dataclasses import replace
from uuid import uuid4

from fakes import InMemoryStore, RecordingNotifier, make_event
from taskflow_worker.application.process_event import Outcome, ProcessTaskEvent
from taskflow_worker.domain.events import EventType, TaskStatus


def setup():
    store, notifier = InMemoryStore(), RecordingNotifier()
    return ProcessTaskEvent(store, notifier), store, notifier


async def test_applies_an_event_and_notifies_on_completion():
    process, store, notifier = setup()
    completed = make_event(type=EventType.COMPLETED, status=TaskStatus.COMPLETED)

    assert await process.execute(completed) is Outcome.APPLIED

    assert store.tasks[completed.task_id] == completed
    assert notifier.sent == [completed]


async def test_a_redelivered_event_has_no_effect():
    process, _, notifier = setup()
    completed = make_event(type=EventType.COMPLETED, status=TaskStatus.COMPLETED)

    await process.execute(completed)
    assert await process.execute(completed) is Outcome.DUPLICATE

    assert len(notifier.sent) == 1


async def test_a_late_event_does_not_overwrite_newer_state():
    process, store, _ = setup()
    newer = make_event(version=3, status=TaskStatus.IN_PROGRESS)
    older = replace(newer, event_id=uuid4(), version=1, status=TaskStatus.PENDING)

    await process.execute(newer)
    assert await process.execute(older) is Outcome.STALE

    assert store.tasks[newer.task_id].status is TaskStatus.IN_PROGRESS


async def test_only_completion_sends_a_notification():
    process, _, notifier = setup()

    await process.execute(make_event())

    assert notifier.sent == []
