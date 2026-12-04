"""Find code that takes the text of an exception which may be a database error, for
the conformance test.

An exception may be a database error when it is bound by an ``except`` clause
that can catch one (bare, ``Exception``, ``BaseException`` or a database error
class), or is a parameter annotated with one of those classes. Its text is
taken by:

- ``str()``, ``repr()``, ``ascii()`` or ``format()`` of it, or of its ``orig``,
  ``__cause__`` or ``__context__``;
- putting it in an f-string, ``"..." % ...`` or ``"...".format(...)``;
- reading its ``args``, ``message``, ``detail``, ``params`` or ``pgerror``, or
  its ``__str__``/``__repr__``;
- formatting the traceback being handled (``traceback.format_exc`` and friends).

That is fine:

- in a call on a logger, since the Sentry scrubber sees what is logged;
- in a ``raise``, since whatever stores the new exception's text reaches the
  original through its chain; an ``HTTPException`` is a reply, so not there;
- under ``if isinstance(exc, SomethingNarrower):``.

Everything else goes through
``platform_shared.core.storable_exception_text.storable_exception_text``.

Not found: an exception handed to a function whose parameter isn't annotated,
and the text of an exception caught by a narrower class.
"""
from __future__ import annotations

import ast
import re
from collections.abc import Iterator
from dataclasses import dataclass

_MAY_BE_DATABASE_ERRORS = frozenset({
    "BaseException",
    "BaseExceptionGroup",
    "DBAPIError",
    "DataError",
    "DatabaseError",
    "Exception",
    "ExceptionGroup",
    "IntegrityError",
    "InterfaceError",
    "InternalError",
    "InvalidRequestError",
    "NotSupportedError",
    "OperationalError",
    "PendingRollbackError",
    "PostgresError",
    "ProgrammingError",
    "SQLAlchemyError",
    "StatementError",
})
_TEXT_FUNCTIONS = frozenset({"ascii", "format", "repr", "str"})
_TEXT_ATTRIBUTES = frozenset({"__repr__", "__str__", "args", "detail", "message", "params", "pgerror"})
_WRAPPED_ERROR_ATTRIBUTES = frozenset({"__cause__", "__context__", "orig"})
_TRACEBACK_FUNCTIONS = frozenset({
    "traceback.format_exc",
    "traceback.format_exception",
    "traceback.format_exception_only",
    "traceback.print_exc",
})
_LOG_METHODS = frozenset({"critical", "debug", "error", "exception", "info", "log", "warning"})
_LOGGER_NAME = re.compile(r"(^|\.)_?(log|logger|logging)$")
_HTTP_REPLY = "HTTPException"


@dataclass(frozen=True)
class ExceptionTextUse:
    line: int
    code: str
    function: str


def find_exception_text_uses(source: str) -> list[ExceptionTextUse]:
    """Every place ``source`` takes such an exception's text outside the allowed ones."""
    module = ast.parse(source)
    parents = {child: node for node in ast.walk(module) for child in ast.iter_child_nodes(node)}
    found: set[ExceptionTextUse] = set()
    for body, name in _bindings(module):
        for statement in body:
            for node in ast.walk(statement):
                if _takes_text(node, name) and not _allowed(node, name, parents):
                    found.add(ExceptionTextUse(node.lineno, ast.unparse(node), _function_of(node, parents)))
    return sorted(found, key=lambda use: (use.line, use.code))


def _function_of(node: ast.AST, parents: dict[ast.AST, ast.AST]) -> str:
    """The name of the function ``node`` is in, or "" at module level."""
    while node in parents:
        node = parents[node]
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            return node.name
    return ""


def _bindings(module: ast.Module) -> Iterator[tuple[list[ast.stmt], str | None]]:
    """Each block in which a name (or, for a bare ``except:``, the handled exception) may be a database error."""
    for node in ast.walk(module):
        if isinstance(node, ast.ExceptHandler):
            if node.type is None or _may_be_database_error(node.type):
                yield node.body, node.name
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            arguments = node.args
            for argument in [*arguments.posonlyargs, *arguments.args, *arguments.kwonlyargs]:
                if argument.annotation is not None and _may_be_database_error(argument.annotation):
                    yield node.body, argument.arg


def _may_be_database_error(types: ast.expr) -> bool:
    """``types`` (an ``except`` clause's or an annotation) names a class a database error is an instance of."""
    if isinstance(types, ast.Tuple):
        return any(_may_be_database_error(item) for item in types.elts)
    if isinstance(types, ast.BinOp):
        return _may_be_database_error(types.left) or _may_be_database_error(types.right)
    if isinstance(types, ast.Subscript) and ast.unparse(types.value).endswith(("Optional", "Union")):
        return _may_be_database_error(types.slice)
    if isinstance(types, ast.Constant) and isinstance(types.value, str):
        return _may_be_database_error(ast.parse(types.value, mode="eval").body)
    return ast.unparse(types).rsplit(".", 1)[-1] in _MAY_BE_DATABASE_ERRORS


def _is_error(node: ast.AST, name: str | None) -> bool:
    """``node`` is the exception bound to ``name``, or an error it wraps."""
    while isinstance(node, ast.Attribute) and node.attr in _WRAPPED_ERROR_ATTRIBUTES:
        node = node.value
    return isinstance(node, ast.Name) and node.id == name


def _takes_text(node: ast.AST, name: str | None) -> bool:
    if isinstance(node, ast.Call):
        function = ast.unparse(node.func)
        if function in _TRACEBACK_FUNCTIONS:
            return True
        formats_a_literal = (
            isinstance(node.func, ast.Attribute)
            and node.func.attr == "format"
            and isinstance(node.func.value, ast.Constant)
        )
        if function in _TEXT_FUNCTIONS or formats_a_literal:
            values = [*node.args, *(keyword.value for keyword in node.keywords)]
            return any(_is_error(value, name) for value in values)
        return False
    if isinstance(node, ast.FormattedValue):
        return _is_error(node.value, name)
    if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Mod) and isinstance(node.left, ast.Constant):
        values = node.right.elts if isinstance(node.right, ast.Tuple) else [node.right]
        return any(_is_error(value, name) for value in values)
    if isinstance(node, ast.Attribute):
        return node.attr in _TEXT_ATTRIBUTES and _is_error(node.value, name)
    return False


def _allowed(node: ast.AST, name: str | None, parents: dict[ast.AST, ast.AST]) -> bool:
    replies = False
    child = node
    while child in parents:
        parent = parents[child]
        if isinstance(child, ast.Call):
            if _is_log_call(child):
                return True
            replies = replies or ast.unparse(child.func).endswith(_HTTP_REPLY)
        if isinstance(parent, ast.Raise) and not replies:
            return True
        if isinstance(parent, ast.If) and child in parent.body and _narrows(parent.test, name):
            return True
        if isinstance(parent, ast.IfExp) and child is parent.body and _narrows(parent.test, name):
            return True
        child = parent
    return False


def _is_log_call(call: ast.Call) -> bool:
    return (
        isinstance(call.func, ast.Attribute)
        and call.func.attr in _LOG_METHODS
        and _LOGGER_NAME.search(ast.unparse(call.func.value)) is not None
    )


def _narrows(test: ast.expr, name: str | None) -> bool:
    """``test`` holds only when ``name`` is an instance of a class no database error is."""
    if isinstance(test, ast.BoolOp) and isinstance(test.op, ast.And):
        return any(_narrows(value, name) for value in test.values)
    return (
        isinstance(test, ast.Call)
        and ast.unparse(test.func) == "isinstance"
        and len(test.args) == 2
        and isinstance(test.args[0], ast.Name)
        and test.args[0].id == name
        and not _may_be_database_error(test.args[1])
    )
