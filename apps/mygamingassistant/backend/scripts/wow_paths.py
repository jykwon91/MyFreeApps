"""Where the WoW Forever data the generators write lives: the package the website and the phone app share."""
from __future__ import annotations

from pathlib import Path

APP_DIR = Path(__file__).resolve().parents[2]
#: Relative to the app's folder, as `git` pathspecs run there want it.
WOW_DATA_PATH = "api-client/src/wow/data"
WOW_DATA_DIR = APP_DIR / WOW_DATA_PATH
