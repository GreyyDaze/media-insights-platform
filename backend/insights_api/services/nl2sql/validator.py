"""SQL validation / guardrails for AI-generated queries.

Uses ``sqlglot`` to parse the generated SQL into an AST and then enforces the
policy from the PRD:

* exactly one statement, and it must be a SELECT (CTEs allowed);
* no DML/DDL nodes anywhere in the tree;
* every referenced table is on the allow-list;
* every referenced column exists in the schema (or is a query-defined alias);
* ``LIMIT`` is injected (capped) when missing or too large;
* subquery nesting is capped.

The validator never executes SQL and never mutates user input in place.
"""

from __future__ import annotations

from dataclasses import dataclass, field

import sqlglot
from sqlglot import exp

from .schema import POSTGRES_SCHEMA, Schema

# Node keys that must never appear, regardless of nesting.
_FORBIDDEN_KEYS = {
    "insert",
    "update",
    "delete",
    "drop",
    "create",
    "alter",
    "merge",
    "truncate",
    "truncatetable",
    "grant",
    "command",
    "copy",
}

# Functions the generated query may call. Everything else is rejected: a
# table-valued function (pg_read_file, generate_series, ...) is not a table the
# allow-list check can see, and side-effecting functions (pg_sleep) are DoS
# vectors. This is an allow-list on purpose -- extend it deliberately.
_ALLOWED_FUNCTIONS = {
    # aggregates / statistical
    "count", "sum", "avg", "min", "max", "median", "mode",
    "stddev", "stddev_pop", "stddev_samp", "variance", "var_pop", "var_samp",
    "percentile_cont", "percentile_disc", "string_agg", "array_agg",
    "bool_and", "bool_or", "every",
    # window
    "rank", "dense_rank", "row_number", "ntile", "lag", "lead",
    "first_value", "last_value", "nth_value", "percent_rank", "cume_dist",
    # scalar / math
    "round", "abs", "ceil", "ceiling", "floor", "power", "sqrt", "sign", "mod",
    "greatest", "least", "coalesce", "nullif", "cast", "try_cast",
    # strings
    "lower", "upper", "trim", "btrim", "ltrim", "rtrim", "length",
    "substring", "substr", "concat", "concat_ws", "split_part", "replace",
    "regexp_replace", "initcap", "left", "right",
    # dates
    "date_trunc", "date_part", "extract", "to_char", "to_date", "to_timestamp",
    "age", "now", "current_date", "current_timestamp", "make_date",
    "timestamp_trunc", "timestamp_add", "timestamp_diff",
    "date_add", "date_diff", "date_sub",
    # arrays / misc
    "array", "any", "all",
}


@dataclass
class ValidationResult:
    ok: bool
    sql: str | None = None
    reason: str | None = None
    warnings: list[str] = field(default_factory=list)
    tables: set[str] = field(default_factory=set)
    limit_injected: bool = False
    max_depth: int = 0


def _max_select_depth(expression: exp.Expression) -> int:
    depth = 0
    for select in expression.find_all(exp.Select):
        current = 0
        parent = select.parent
        while parent is not None:
            if isinstance(parent, exp.Select):
                current += 1
            parent = parent.parent
        depth = max(depth, current)
    return depth + 1 if any(True for _ in expression.find_all(exp.Select)) else 0


def _cte_names(expression: exp.Expression) -> set[str]:
    return {cte.alias_or_name.lower() for cte in expression.find_all(exp.CTE) if cte.alias}


def _alias_names(expression: exp.Expression) -> set[str]:
    return {a.alias.lower() for a in expression.find_all(exp.Alias) if a.alias}


def _check_tables(
    expression: exp.Expression, ctes: set[str], schema: Schema
) -> tuple[set[str], str | None]:
    used: set[str] = set()
    for table in expression.find_all(exp.Table):
        # A table whose name node is not a plain identifier is a table-valued
        # function (pg_read_file(...), generate_series(...), ...): it is not on
        # any allow-list, so reject it instead of skipping the empty name.
        if not isinstance(table.this, exp.Identifier):
            return used, f"Table-valued function not allowed: {table.sql()!r}"
        name = table.name.lower()
        if not name or name in ctes:
            continue
        if name not in schema.tables:
            return used, f"Unknown table referenced: {table.name!r}"
        used.add(name)
    return used, None


def _check_functions(expression: exp.Expression) -> str | None:
    """Reject any function call outside the allow-list."""
    for node in expression.find_all(exp.Func):
        if isinstance(node, exp.Anonymous):
            name = str(node.this).lower()
        else:
            name = node.sql_name().lower()
        if name not in _ALLOWED_FUNCTIONS:
            return f"Function not allowed: {name.upper()}()"
    return None


def _check_columns(
    expression: exp.Expression, aliases: set[str], schema: Schema
) -> str | None:
    known = schema.allowed_columns() | aliases
    for column in expression.find_all(exp.Column):
        name = column.name.lower()
        if not name:
            continue
        table = (column.table or "").lower()
        if table and table in schema.tables:
            if name not in {c.lower() for c in schema.tables[table]} and name not in aliases:
                return f"Unknown column {name!r} on table {table!r}"
            continue
        if name not in known:
            return f"Unknown column referenced: {column.name!r}"
    return None


def validate_sql(
    sql: str,
    *,
    max_rows: int,
    max_subquery_depth: int,
    schema: Schema = POSTGRES_SCHEMA,
) -> ValidationResult:
    """Validate and normalize a generated SQL string against ``schema``."""
    if not sql or not sql.strip():
        return ValidationResult(ok=False, reason="Empty SQL.")

    try:
        statements = sqlglot.parse(sql, read=schema.dialect)
    except sqlglot.errors.ParseError as exc:
        return ValidationResult(ok=False, reason=f"Could not parse SQL: {exc}")

    statements = [s for s in statements if s is not None]
    if len(statements) != 1:
        return ValidationResult(
            ok=False,
            reason="Exactly one SQL statement is allowed.",
        )

    expression = statements[0]

    if not isinstance(expression, exp.Select):
        return ValidationResult(
            ok=False,
            reason="Only SELECT statements are allowed.",
        )

    for node in expression.walk():
        key = node[0].key if isinstance(node, tuple) else node.key
        if key in _FORBIDDEN_KEYS:
            return ValidationResult(
                ok=False,
                reason=f"Disallowed statement or clause: {key.upper()}.",
            )

    ctes = _cte_names(expression)
    tables, table_error = _check_tables(expression, ctes, schema)
    if table_error:
        return ValidationResult(ok=False, reason=table_error, tables=tables)

    function_error = _check_functions(expression)
    if function_error:
        return ValidationResult(ok=False, reason=function_error, tables=tables)

    column_error = _check_columns(expression, _alias_names(expression), schema)
    if column_error:
        return ValidationResult(ok=False, reason=column_error, tables=tables)

    depth = _max_select_depth(expression)
    if depth > max_subquery_depth + 1:
        return ValidationResult(
            ok=False,
            reason=f"Query nests {depth} levels deep (limit {max_subquery_depth + 1}).",
            tables=tables,
            max_depth=depth,
        )

    warnings: list[str] = []
    limit_injected = False
    existing_limit = expression.args.get("limit")
    if existing_limit is None:
        expression = expression.limit(max_rows)
        limit_injected = True
        warnings.append(f"LIMIT {max_rows} injected by the validator.")
    else:
        try:
            value = int(existing_limit.expression.this)
        except (AttributeError, TypeError, ValueError):
            # LIMIT ALL / LIMIT NULL / LIMIT (expr): cannot be proven bounded,
            # so replace it -- keeping the original node would leave the query
            # effectively unbounded while looking capped.
            expression = expression.limit(max_rows)
            limit_injected = True
            warnings.append(f"Non-literal LIMIT replaced with {max_rows} by the validator.")
            value = max_rows
        if value > max_rows:
            expression = expression.limit(max_rows)
            limit_injected = True
            warnings.append(f"LIMIT capped to {max_rows} by the validator.")

    return ValidationResult(
        ok=True,
        sql=expression.sql(dialect=schema.dialect),
        warnings=warnings,
        tables=tables,
        limit_injected=limit_injected,
        max_depth=depth,
    )
