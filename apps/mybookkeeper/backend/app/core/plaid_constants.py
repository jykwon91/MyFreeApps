"""Plaid bank-sync tunables and fixed wire values.

Environment URLs, the products MBK asks for, and the knobs the sync uses. No
secrets here: credentials come from ``PLAID_CLIENT_ID`` / ``PLAID_SECRET``
(``app/core/config.py``).
"""
from typing import Final

PLAID_ENVIRONMENT_URLS: Final[dict[str, str]] = {
    "sandbox": "https://sandbox.plaid.com",
    "production": "https://production.plaid.com",
}

PLAID_CLIENT_NAME: Final = "MyBookkeeper"
PLAID_PRODUCTS: Final[tuple[str, ...]] = ("transactions",)
# Consent asked for at Link but no data pulled, so a bank without investment
# accounts still links and nothing is billed until ``/investments/holdings/get``
# is called — which the sync does only for an item with an investment account.
# Plaid's recommendation for personal finance:
# https://plaid.com/docs/link/initializing-products/ ("Transactions with
# Liabilities and/or Investments"). Not ``optional_products``: that bills
# Investments at item creation on every item it can be added to.
PLAID_ADDITIONAL_CONSENTED_PRODUCTS: Final[tuple[str, ...]] = ("investments",)
PLAID_COUNTRY_CODES: Final[tuple[str, ...]] = ("US",)
PLAID_LANGUAGE: Final = "en"

# Two years of history on the first sync — enough for this and last tax year.
# Plaid's default is 90 days, and the value can only be set when the item is
# created, so it has to be generous up front.
PLAID_TRANSACTIONS_DAYS_REQUESTED: Final = 730

# Plaid's own cap on /transactions/sync page size.
PLAID_SYNC_PAGE_SIZE: Final = 500
# A sync that keeps hitting TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION
# restarts from its first cursor this many times before giving up until the
# next trigger.
PLAID_SYNC_MAX_RESTARTS: Final = 3

PLAID_CONNECT_NOT_ALLOWED_MESSAGE: Final = (
    "You can't connect a bank to this workspace anymore. Ask its owner for access, then try again."
)

PLAID_HTTP_TIMEOUT_SECONDS: Final = 30.0

# The path Plaid posts webhooks to, behind the public origin
# (``FRONTEND_URL``). Docker Caddy strips ``/api`` before the backend sees it.
PLAID_WEBHOOK_PATH: Final = "/api/plaid/webhook"

# The page OAuth banks (Chase) send the person back to, behind the same
# origin. ``FRONTEND_URL`` + this path must be registered in the Plaid
# dashboard (Team Settings > API > Allowed redirect URIs).
PLAID_OAUTH_REDIRECT_PATH: Final = "/plaid-oauth"

# Where an OAuth bank returns to the phone app on iOS, behind the same origin:
# a universal link the app claims through ``ios.associatedDomains`` in
# ``mobile/app.json`` and the website's ``.well-known/apple-app-site-association``,
# which names only this path. Its own path, not ``/plaid-oauth``, so a website
# user on an iPhone with the app installed still gets the website's page.
# ``FRONTEND_URL`` + this path must be registered in the Plaid dashboard too.
PLAID_IOS_OAUTH_REDIRECT_PATH: Final = "/mobile/plaid-oauth"

# The phone app's Android package (``android.package`` in
# ``mobile/app.json``), which OAuth banks return to on Android. It must be on
# the Plaid dashboard's allowed Android package names.
PLAID_ANDROID_PACKAGE_NAME: Final = "org.myfreeapps.mybookkeeper"

# Webhook verification (https://plaid.com/docs/api/webhooks/webhook-verification/).
PLAID_VERIFICATION_HEADER: Final = "Plaid-Verification"
PLAID_WEBHOOK_JWT_ALGORITHM: Final = "ES256"
PLAID_WEBHOOK_MAX_AGE_SECONDS: Final = 300
PLAID_VERIFICATION_KEY_CACHE_SECONDS: Final = 24 * 60 * 60

# Stored on every transaction the sync creates (``transactions.external_source``).
PLAID_EXTERNAL_SOURCE: Final = "plaid"

# The two legs of a transfer between banks post up to a few business days
# apart, so a counterpart is looked for this many calendar days either side.
PLAID_TRANSFER_MATCH_WINDOW_DAYS: Final = 5

# How far apart a synced row and the same money already on file from an email
# or document may be dated. A person-to-person payment (matched on the payer's
# name too) is read from the alert the day it is sent and posts a few days
# later; any other row is matched on its vendor and posts within a few days of
# the bill or receipt.
PLAID_COPY_MATCH_WINDOW_DAYS_P2P: Final = 4
PLAID_COPY_MATCH_WINDOW_DAYS_OTHER: Final = 3
# A bill is dated when it is issued and its autopay posts weeks later. A bank
# payment up to this many days after the bill on file can be that bill's
# payment. Under the shortest month, so it never reaches last month's bill.
PLAID_BILL_PAYMENT_MAX_DAYS: Final = 27
# The categories of rows on file that are bills paid that way.
PLAID_BILL_CATEGORIES: Final[frozenset[str]] = frozenset({"utilities"})
# A vendor shorter than this, once normalized, is too generic to match inside a
# longer name; a bill's biller ("AT&T") still matches when the names are equal.
PLAID_COPY_MIN_VENDOR_LENGTH: Final = 4
# Payment rails, not payees: a row filed under one of these says how the money
# moved, not who it went to, so it can only be matched on the payer's name.
PLAID_COPY_P2P_RAILS: Final[frozenset[str]] = frozenset({
    "zelle", "venmo", "cashapp", "paypal", "wise",
})

# Plaid error codes the app routes on
# (https://plaid.com/docs/errors/item/, /errors/transactions/).
PLAID_ERROR_ITEM_LOGIN_REQUIRED: Final = "ITEM_LOGIN_REQUIRED"
PLAID_ERROR_ITEM_NOT_FOUND: Final = "ITEM_NOT_FOUND"
PLAID_ERROR_MUTATION_DURING_PAGINATION: Final = "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION"
# The client's Plaid account isn't enabled for a product it asked for
# (https://plaid.com/docs/errors/invalid-input/#invalid_product).
PLAID_ERROR_INVALID_PRODUCT: Final = "INVALID_PRODUCT"

# What ``/link/token/create`` answers when this server's Plaid setup is wrong
# rather than Plaid being down: keys, environment, products, or a redirect URI
# or Android package the dashboard doesn't list
# (https://plaid.com/docs/errors/invalid-request/, /errors/invalid-input/).
# Trying again can't help, so these are told as "not set up" and logged at ERROR.
PLAID_LINK_CONFIG_ERROR_CODES: Final[frozenset[str]] = frozenset({
    "INVALID_FIELD",
    "INVALID_CONFIGURATION",
    "INVALID_API_KEYS",
    "UNAUTHORIZED_ENVIRONMENT",
    PLAID_ERROR_INVALID_PRODUCT,
})

# What ``/investments/holdings/get`` can answer with that means "no holdings
# from this item right now", by what the app does about it
# (https://plaid.com/docs/errors/item/, /errors/invalid-input/).
# The person has to grant consent in Link update mode.
PLAID_ERROR_ADDITIONAL_CONSENT_REQUIRED: Final = "ADDITIONAL_CONSENT_REQUIRED"
# Plaid is still preparing the data; the HOLDINGS webhook or the next sync
# picks it up.
PLAID_ERROR_PRODUCT_NOT_READY: Final = "PRODUCT_NOT_READY"
# The item can never give holdings as it stands.
PLAID_HOLDINGS_UNAVAILABLE_CODES: Final[frozenset[str]] = frozenset({
    "PRODUCTS_NOT_SUPPORTED",
    "NO_INVESTMENT_ACCOUNTS",
    PLAID_ERROR_INVALID_PRODUCT,
})
# Item states that need the person to sign in to their bank again.
PLAID_REAUTH_ERROR_CODES: Final[frozenset[str]] = frozenset({
    PLAID_ERROR_ITEM_LOGIN_REQUIRED,
    "PENDING_EXPIRATION",
    "PENDING_DISCONNECT",
})

# Webhook types and codes the app acts on.
PLAID_WEBHOOK_TYPE_TRANSACTIONS: Final = "TRANSACTIONS"
PLAID_WEBHOOK_TYPE_ITEM: Final = "ITEM"
PLAID_WEBHOOK_SYNC_UPDATES_AVAILABLE: Final = "SYNC_UPDATES_AVAILABLE"
PLAID_WEBHOOK_ITEM_ERROR: Final = "ERROR"
PLAID_WEBHOOK_LOGIN_REPAIRED: Final = "LOGIN_REPAIRED"
PLAID_WEBHOOK_ITEM_REAUTH_CODES: Final[frozenset[str]] = frozenset({
    "PENDING_EXPIRATION",
    "PENDING_DISCONNECT",
})
PLAID_WEBHOOK_USER_PERMISSION_REVOKED: Final = "USER_PERMISSION_REVOKED"
# https://plaid.com/docs/api/products/investments/ (HOLDINGS: DEFAULT_UPDATE)
PLAID_WEBHOOK_TYPE_HOLDINGS: Final = "HOLDINGS"
PLAID_WEBHOOK_HOLDINGS_DEFAULT_UPDATE: Final = "DEFAULT_UPDATE"

# Longest values accepted from the Link front end for display-only fields.
PLAID_INSTITUTION_ID_MAX_LENGTH: Final = 50
PLAID_ID_MAX_LENGTH: Final = 100
PLAID_PUBLIC_TOKEN_MAX_LENGTH: Final = 200
PLAID_ERROR_CODE_MAX_LENGTH: Final = 100
PLAID_ERROR_TYPE_MAX_LENGTH: Final = 50

# ``chk_txn_tax_year`` floor. Plaid can return older history for some banks;
# those rows are skipped rather than violating the constraint.
PLAID_MIN_TRANSACTION_YEAR: Final = 2020

# Per-user budgets for the routes that call Plaid or queue a sync, so one signed-in
# caller can't spend the server's shared Plaid client rate limit.
# Sync now, connect (which queues the first sync) and reconnect (which queues one) share one budget:
# a person pressing Sync now by hand stays far under 30 an hour, and connecting or reconnecting a few banks
# in a sitting fits beside it.
PLAID_SYNC_TRIGGERS_PER_HOUR: Final = 30
# Opening Link takes one token; a person may open it a few times (a wrong bank, a closed window) and the phone
# renews an expired token once per attempt, so 20 an hour covers a long sitting.
PLAID_LINK_TOKENS_PER_HOUR: Final = 20
# Each disconnect calls Plaid to remove the item; a person has few banks, so 30 an hour is never reached by hand.
PLAID_DISCONNECTS_PER_HOUR: Final = 30
PLAID_LIMIT_WINDOW_SECONDS: Final = 3600
