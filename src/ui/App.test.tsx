// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";

// Every chime starts at least one oscillator, so recording the start times
// tells us exactly when the app rings.
let ringsAt: number[] = [];

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  private node() {
    const param = () => ({
      value: 0,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
    });
    const node = {
      gain: param(),
      frequency: param(),
      connect: (next: unknown) => next,
      start: () => ringsAt.push(performance.now()),
      stop() {},
    };
    return node;
  }
  createGain = () => this.node();
  createOscillator = () => this.node();
  createBiquadFilter = () => this.node();
  resume() {}
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;

// Small steps, so React renders between ticks as it does in the real app.
function advance(ms: number) {
  for (let left = ms; left > 0; left -= 500) {
    act(() => vi.advanceTimersByTime(Math.min(500, left)));
  }
}

const minutesField = () =>
  screen.getByPlaceholderText("20") as HTMLInputElement;
const setMinutes = (value: string) =>
  fireEvent.change(minutesField(), { target: { value } });
const workIsOver = () => screen.queryByText("Continue") !== null;

function takeBreak() {
  ringsAt = [];
  fireEvent.click(screen.getByText("Continue"));
  // 23 s break + the double ping before work restarts, plus a margin
  advance(30 * SECOND);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  ringsAt = [];
  render(<App />);
  advance(SECOND);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("pings twice after the break and then works quietly for 20 minutes", () => {
  advance(20 * MINUTE);
  expect(workIsOver()).toBe(true);

  takeBreak();
  expect(ringsAt).toHaveLength(2);

  ringsAt = [];
  advance(19 * MINUTE);
  expect(ringsAt).toHaveLength(0);
  advance(MINUTE);
  expect(workIsOver()).toBe(true);
});

it.each(["", "0"])(
  'keeps the last work length when the minutes field holds "%s"',
  (value) => {
    setMinutes(value);
    advance(20 * MINUTE);

    for (let round = 0; round < 3; round++) {
      takeBreak();
      expect(workIsOver()).toBe(false);
      expect(ringsAt).toHaveLength(2);
      expect(minutesField().value).toBe("20");

      advance(20 * MINUTE);
      expect(workIsOver()).toBe(true);
    }
  }
);

it("goes back to the length the user chose, not to 20", () => {
  setMinutes("5");
  fireEvent.keyDown(window, { key: "Enter" });
  advance(MINUTE);
  setMinutes("");
  advance(4 * MINUTE + SECOND);
  expect(workIsOver()).toBe(true);

  takeBreak();
  expect(minutesField().value).toBe("5");
  advance(5 * MINUTE);
  expect(workIsOver()).toBe(true);
});

it("still uses a new length typed during work for the next session", () => {
  setMinutes("7");
  advance(20 * MINUTE);

  takeBreak();
  ringsAt = [];
  advance(6 * MINUTE);
  expect(ringsAt).toHaveLength(0);
  advance(MINUTE);
  expect(workIsOver()).toBe(true);
});
