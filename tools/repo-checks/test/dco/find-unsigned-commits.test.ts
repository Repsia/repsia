import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findUnsignedCommits } from "../../src/dco/find-unsigned-commits.ts";
import {
  createTemporaryRepository,
  type TemporaryRepository,
} from "../support/temporary-repository.ts";

const signOff = "Signed-off-by: Synthetic Author <author@example.com>";

let repository: TemporaryRepository;

const commit = (...messageParagraphs: string[]): void => {
  const messages = messageParagraphs.flatMap((paragraph) => ["-m", paragraph]);
  repository.git("commit", "--quiet", "--allow-empty", ...messages);
};

const unsignedSubjects = (range = "base..HEAD"): string[] =>
  findUnsignedCommits(repository.path, range).map((unsigned) => unsigned.subject);

describe("findUnsignedCommits", () => {
  beforeEach(() => {
    repository = createTemporaryRepository();
    commit("chore: unsigned history before the range");
    repository.git("tag", "base");
  });

  afterEach(() => {
    repository.remove();
  });

  it("accepts a commit signed off by its author", () => {
    commit("feat: signed", signOff);

    expect(unsignedSubjects()).toEqual([]);
  });

  it("accepts a sign-off that shares the trailer block with other trailers", () => {
    commit("feat: signed", `Co-Authored-By: Helper <helper@example.com>\n${signOff}`);

    expect(unsignedSubjects()).toEqual([]);
  });

  it("accepts the author sign-off among several, ignoring email case", () => {
    commit(
      "feat: signed",
      "Signed-off-by: Reviewer <reviewer@example.com>\nSigned-off-by: Synthetic Author <Author@Example.com>",
    );

    expect(unsignedSubjects()).toEqual([]);
  });

  it("reports the hash, author and subject of a commit without sign-off", () => {
    commit("feat: unsigned");

    expect(findUnsignedCommits(repository.path, "base..HEAD")).toEqual([
      {
        hash: repository.git("rev-parse", "HEAD").trim(),
        authorEmail: "author@example.com",
        subject: "feat: unsigned",
      },
    ]);
  });

  it.each([
    ["someone else", "Signed-off-by: Other <other@example.com>"],
    ["a longer address", "Signed-off-by: Other <author@example.com.invalid>"],
    ["no address", "Signed-off-by: author@example.com"],
  ])("reports a commit signed off by %s", (_case, trailer) => {
    commit("feat: wrong sign-off", trailer);

    expect(unsignedSubjects()).toEqual(["feat: wrong sign-off"]);
  });

  it("reports a sign-off that is only quoted in the body", () => {
    commit("feat: quoted", signOff, "This text follows the quoted line, so it is not a trailer.");

    expect(unsignedSubjects()).toEqual(["feat: quoted"]);
  });

  it("reports every unsigned commit in the range", () => {
    commit("feat: first");
    commit("feat: second", signOff);
    commit("feat: third");

    expect(unsignedSubjects()).toEqual(["feat: third", "feat: first"]);
  });

  it("skips merge commits", () => {
    repository.git("switch", "--quiet", "--create", "topic");
    commit("feat: on topic", signOff);
    repository.git("switch", "--quiet", "main");
    commit("feat: on main", signOff);
    repository.git("merge", "--quiet", "--no-ff", "--no-edit", "topic");

    expect(unsignedSubjects()).toEqual([]);
  });

  it.each([
    ["an unknown revision", "missing..HEAD"],
    ["an empty range", "HEAD..HEAD"],
    ["a single revision", "HEAD"],
    ["an option", "--all"],
    ["an option disguised as a range", "--output=x..y"],
    ["nothing", ""],
  ])("fails closed on %s", (_case, range) => {
    commit("feat: signed", signOff);

    expect(() => findUnsignedCommits(repository.path, range)).toThrow();
  });
});
