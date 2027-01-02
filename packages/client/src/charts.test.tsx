import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DIMENSIONS } from "@membership/shared/dimensions";
import type { DimensionScores } from "@membership/shared/scoring";
import { countTicks, ScoreRadar, ScoreTrend } from "./charts";

beforeEach(() => {
  // jsdom has no layout.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(300);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

it.each([
  [0, [0, 1, 2, 3, 4]],
  [4, [0, 1, 2, 3, 4]],
  [5, [0, 2, 4, 6, 8]],
  [41, [0, 15, 30, 45, 60]],
  [6000, [0, 1500, 3000, 4500, 6000]],
])("scales counts up to %i with round numbers", (highest, ticks) => {
  expect(countTicks(highest)).toEqual(ticks);
});

it("draws no line through a missing score", () => {
  const points = [1, null, 3, 4].map((score, index) => ({ label: `${index}`, score }));
  const { container } = render(<ScoreTrend points={points} seriesLabel="Score" />);
  const line = [...container.querySelectorAll("path")].map((path) => path.getAttribute("d")).join(" ");
  expect(line).not.toBe("");
  expect(line).not.toMatch(/NaN|null|undefined/);
  expect(line.match(/M/g)).toHaveLength(2);
});

it("leaves a dimension without a score out of the radar", () => {
  const scores = Object.fromEntries(
    DIMENSIONS.map((key, index) => [key, index === 0 ? null : 3]),
  ) as DimensionScores;
  const { container } = render(<ScoreRadar series={[{ key: "now", label: "Now", scores }]} />);
  expect(container.innerHTML).not.toMatch(/NaN|undefined/);
});

it("shows the value under the pointer until Escape", () => {
  const points = [2, 4].map((score, index) => ({ label: `Round ${index + 1}`, score }));
  const { container } = render(<ScoreTrend points={points} seriesLabel="Our average" />);
  // jsdom's pointer events have no position.
  const move = new MouseEvent("pointermove", { bubbles: true, clientX: 570, clientY: 100 });
  fireEvent(container.querySelector("svg")!, move);
  expect(screen.getByText("Our average")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByText("Our average")).toBeNull();
});
