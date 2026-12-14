"""Limits for LinkedIn's connections export and the rows kept from it."""

# The upload itself: the .csv, or the export .zip.
CONNECTIONS_UPLOAD_MAX_BYTES = 5 * 1024 * 1024
# What Connections.csv may grow to when unzipped.
CONNECTIONS_CSV_MAX_BYTES = 10 * 1024 * 1024
# The name of the file read out of the export .zip; nothing else in it is opened.
CONNECTIONS_CSV_NAME = "connections.csv"

# A field past its limit marks the row as broken, and the row is skipped.
CONNECTION_NAME_MAX_LEN = 100
CONNECTION_POSITION_MAX_LEN = 200
CONNECTION_COMPANY_MAX_LEN = 300
CONNECTION_URL_MAX_LEN = 2048
