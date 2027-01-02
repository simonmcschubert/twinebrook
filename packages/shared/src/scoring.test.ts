import { describe, expect, it } from "vitest";
import { computeResults, scoresOf, weakestDimensions, type Answer } from "./scoring";

const answer = (value: Answer) => ({ dimension: "direction" as const, value });

describe("computeResults", () => {
  it("averages answers and leaves out don't know and doesn't apply", () => {
    const { dimensions } = computeResults(([2, 5, 5, null, "not_applicable"] as const).map(answer));
    expect(dimensions.direction).toEqual({ score: 4, answers: 3, unsure: 1, notApplicable: 1 });
  });

  it("has a score from a single answer on", () => {
    expect(computeResults([answer(2)]).dimensions.direction.score).toBe(2);
  });

  it("has no score, not zero, without answers from 1 to 5", () => {
    const { dimensions } = computeResults([answer(null), answer("not_applicable")]);
    expect(dimensions.direction.score).toBeNull();
    expect(dimensions.people).toEqual({ score: null, answers: 0, unsure: 0, notApplicable: 0 });
  });
});

it("lists the weakest dimensions first and skips missing scores", () => {
  const results = computeResults([answer(4), { dimension: "people", value: 2 }]);
  expect(weakestDimensions(scoresOf(results))).toEqual(["people", "direction"]);
});
