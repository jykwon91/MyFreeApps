"""A Gmail attachment id past the old VARCHAR(255) limit, shared by the Postgres tests of ``email_queue.attachment_id``."""

LONG_ATTACHMENT_ID = "ANGjdJ" + "x" * 594
