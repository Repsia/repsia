import { describe, expect, it } from "vitest";
import { findForbiddenComments } from "../../src/comments/find-comments.ts";

const lines = (...content: string[]): string => content.join("\n");

describe("findForbiddenComments", () => {
  it("reports file, line and text of a line comment", () => {
    const source = lines("const first = 1;", "// explains", "export { first };");

    expect(findForbiddenComments(source, "a.ts")).toEqual([
      { file: "a.ts", line: 2, text: "// explains" },
    ]);
  });

  it.each([
    ["trailing", "a.ts", "export const a = 1; // trailing"],
    ["block", "a.ts", "export const a = /* inline */ 1;"],
    ["documentation block", "a.ts", lines("/** Adds. */", "export function add() {}")],
    ["end of file", "a.ts", lines("export const a = 1;", "// last")],
    ["only content of a file", "a.ts", "// alone"],
    ["empty block", "a.ts", lines("export function noop() {", "  // nothing", "}")],
    ["empty object", "a.ts", "export const a = { /* none */ };"],
    ["empty argument list", "a.ts", "String(/* none */);"],
    ["template expression", "a.ts", "export const a = `${/* hidden */ 1}`;"],
    ["after a shebang", "a.js", lines("#!/usr/bin/env node", "// intro", "export {};")],
    ["JSX expression braces", "a.tsx", "export const a = <div>{/* note */}</div>;"],
    ["JSX attributes", "a.tsx", "export const a = <div /* note */ id='a' />;"],
    ["plain JavaScript", "a.mjs", "export const a = 1; // trailing"],
    ["triple-slash directive", "a.ts", '/// <reference types="node" />'],
    ["lint suppression", "a.ts", lines("// eslint-disable-next-line", "export const a = 1;")],
  ])("reports a %s comment", (_kind, fileName, source) => {
    expect(findForbiddenComments(source, fileName)).toHaveLength(1);
  });

  it("reports each comment once", () => {
    const source = lines("// one", "export const a = 1; /* two */", "/** three */", "export {};");

    expect(findForbiddenComments(source, "a.ts").map((comment) => comment.line)).toEqual([1, 2, 3]);
  });

  it.each([
    ["string", "a.ts", 'export const url = "https://example.com/* not */";'],
    ["template literal", "a.ts", "export const a = `// ${1} /* not */`;"],
    ["regular expression", "a.ts", "export const a = /\\/\\/[/*]+/g;"],
    ["JSX text", "a.tsx", "export const a = <div>// not /* a comment */</div>;"],
    ["JSX text after a child", "a.tsx", "export const a = <p><b>x</b>// not</p>;"],
    ["JSX text on its own line", "a.tsx", lines("export const a = (", "<p>", "// not", "</p>);")],
    ["shebang", "a.js", lines("#!/usr/bin/env node", "export {};")],
  ])("ignores comment markers inside a %s", (_kind, fileName, source) => {
    expect(findForbiddenComments(source, fileName)).toEqual([]);
  });

  it("allows an expect-error directive with a description", () => {
    const source = lines(
      "// @ts-expect-error: the invalid type is the behaviour under test",
      'export const a: number = "a";',
    );

    expect(findForbiddenComments(source, "a.ts")).toEqual([]);
  });

  it.each([
    "// @ts-expect-error",
    "// @ts-expect-error:",
    "// @ts-expect-error: short",
    "// @ts-expect-error:            ",
    "// @ts-expect-error without the separator",
    "/* @ts-expect-error: a long enough description */",
    "/// @ts-expect-error: a long enough description",
    "// @ts-ignore: a long enough description",
    "// @ts-nocheck: a long enough description",
    "// see @ts-expect-error: a long enough description",
  ])("rejects the directive %s", (directive) => {
    const source = lines(directive, "export const a = 1;");

    expect(findForbiddenComments(source, "a.ts")).toHaveLength(1);
  });

  it.each(["a.js", "a.cjs", "a.mjs", "a.jsx"])(
    "reports an expect-error directive in the unchecked file %s",
    (fileName) => {
      const source = lines(
        "// @ts-expect-error: nothing type checks this file",
        "export const a = 1;",
      );

      expect(findForbiddenComments(source, fileName)).toHaveLength(1);
    },
  );

  it("reports an expect-error directive that trails code", () => {
    const source = "export const a = 1; // @ts-expect-error: this suppresses nothing at all";

    expect(findForbiddenComments(source, "a.ts")).toHaveLength(1);
  });

  it("allows an indented expect-error directive", () => {
    const source = lines(
      "export function read() {",
      "  // @ts-expect-error: the invalid type is the behaviour under test",
      '  const a: number = "a";',
      "  return a;",
      "}",
    );

    expect(findForbiddenComments(source, "a.mts")).toEqual([]);
  });

  it.each([
    ["an opening HTML-like comment", "a.cjs", lines("<!-- note", "module.exports = 1;")],
    ["a closing HTML-like comment", "a.js", lines("--> note", "module.exports = 1;")],
    ["a syntax error", "a.ts", "export const = ;"],
    ["type syntax in JavaScript", "a.js", "export const a: number = 1;"],
  ])("fails closed and names the file on %s", (_case, fileName, source) => {
    expect(() => findForbiddenComments(source, fileName)).toThrow(`Cannot parse ${fileName}`);
  });
});
