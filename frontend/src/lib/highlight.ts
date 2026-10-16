/**
 * Minimal, dependency-free SQL tokenizer used to colour-code generated SQL.
 * It preserves the exact source text, so concatenating token text reproduces
 * the input verbatim.
 */

export type SqlTokenType =
  | "keyword"
  | "function"
  | "string"
  | "number"
  | "comment"
  | "punct"
  | "plain";

export interface SqlToken {
  text: string;
  type: SqlTokenType;
}

const KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "BY", "ORDER", "HAVING", "LIMIT",
  "JOIN", "LEFT", "RIGHT", "INNER", "OUTER", "FULL", "ON", "AS", "AND",
  "OR", "NOT", "NULL", "IN", "IS", "BETWEEN", "LIKE", "DESC", "ASC",
  "WITH", "UNION", "ALL", "DISTINCT", "CASE", "WHEN", "THEN", "ELSE",
  "END", "OVER", "PARTITION", "INTERVAL", "TRUE", "FALSE",
]);

const FUNCTIONS = new Set([
  "COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "COALESCE", "NULLIF",
  "MEDIAN", "PERCENTILE_CONT", "RANK", "ROW_NUMBER", "NTILE", "LAG",
  "LEAD", "EXTRACT", "DATE_TRUNC", "CAST", "ABS", "FILTER",
]);

const TOKEN_RE =
  /(--[^\n]*)|('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|(\s+)|([^\s\w]+)/g;

export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_RE.exec(sql)) !== null) {
    const [, comment, str, num, word, whitespace, punct] = match;
    if (comment) {
      tokens.push({ text: comment, type: "comment" });
    } else if (str) {
      tokens.push({ text: str, type: "string" });
    } else if (num) {
      tokens.push({ text: num, type: "number" });
    } else if (word) {
      const upper = word.toUpperCase();
      const type: SqlTokenType = KEYWORDS.has(upper)
        ? "keyword"
        : FUNCTIONS.has(upper)
          ? "function"
          : "plain";
      tokens.push({ text: word, type });
    } else if (whitespace) {
      tokens.push({ text: whitespace, type: "plain" });
    } else if (punct) {
      tokens.push({ text: punct, type: "punct" });
    }
  }

  return tokens;
}
