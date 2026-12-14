"""Field length limits for people, matching the ``people`` columns."""

PERSON_NAME_MAX_LEN = 200
PERSON_TITLE_MAX_LEN = 200
PERSON_LINKEDIN_URL_MAX_LEN = 2048
PERSON_NOTES_MAX_LEN = 5000
# LinkedIn's cap on the note sent with a connection request.
CONNECTION_NOTE_MAX_LEN = 200
# What a drafted follow-up aims for. Not a cap: a longer one is saved as written.
FOLLOW_UP_TARGET_LEN = 500
# The most a saved follow-up may be; far past anything sent, it only bounds the row.
FOLLOW_UP_MAX_LEN = 5000
LINKEDIN_URL_PROBLEM = "Enter a LinkedIn profile link, like linkedin.com/in/name"
# The ``status`` column's width; the values themselves are ``PersonStatus``.
PERSON_STATUS_MAX_LEN = 20
