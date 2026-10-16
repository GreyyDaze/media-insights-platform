import { describe, expect, it } from "vitest";

import { tokenizeSql } from "./highlight";

describe("tokenizeSql", () => {
  it("reproduces the source verbatim", () => {
    const sql = "SELECT genre, ROUND(AVG(revenue), 1) AS roi FROM titles WHERE release_year >= 2021 LIMIT 10";
    expect(tokenizeSql(sql).map((token) => token.text).join("")).toBe(sql);
  });

  it("classifies keywords, functions, numbers and strings", () => {
    const tokens = tokenizeSql("SELECT COUNT(*) FROM titles WHERE genre = 'Drama' LIMIT 5");
    const typeOf = (text: string) => tokens.find((token) => token.text === text)?.type;
    expect(typeOf("SELECT")).toBe("keyword");
    expect(typeOf("COUNT")).toBe("function");
    expect(typeOf("5")).toBe("number");
    expect(typeOf("'Drama'")).toBe("string");
  });
});
