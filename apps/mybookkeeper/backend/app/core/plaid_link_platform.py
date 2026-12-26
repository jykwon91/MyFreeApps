"""Where Plaid Link runs, which decides how an OAuth bank returns to it
(https://plaid.com/docs/link/oauth/). The api-client's ``PlaidLinkPlatform``
mirrors it.

- ``web``: the bank sends the browser back to the website's ``/plaid-oauth``.
- ``android``: Plaid's Android SDK returns to the app named by
  ``android_package_name``; Plaid says to send no ``redirect_uri`` with it.
- ``ios``: Plaid's iOS SDK returns through a universal link, sent as
  ``redirect_uri``: ``PLAID_IOS_OAUTH_REDIRECT_PATH``, its own path, which the
  app claims and the website's page doesn't.
"""
from typing import Literal

PlaidLinkPlatform = Literal["web", "ios", "android"]
