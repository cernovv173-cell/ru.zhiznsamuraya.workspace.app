import { describe, expect, it } from "vitest";

import { calendarDays, matchesDate, sameDay } from "./calendar";

const date = (month: number, day: number, year = 2026) => new Date(year, month - 1, day);

describe("calendar dates", () => {
  it("fills complete weeks across a year boundary", () => {
    const days = calendarDays(date(1, 15));
    expect(days).toHaveLength(42);
    expect(days[0]).toEqual(date(12, 28, 2025));
    expect(days.at(-1)).toEqual(date(2, 7));
    expect(new Set(days.map((day) => day.getTime())).size).toBe(42);
  });

  it("includes February 29 in leap years only", () => {
    expect(calendarDays(date(2, 1, 2028)).some((day) => sameDay(day, date(2, 29, 2028)))).toBe(
      true,
    );
    expect(calendarDays(date(2, 1)).filter((day) => day.getMonth() === 1)).toHaveLength(28);
  });

  it("compares calendar days independently of the time of day", () => {
    expect(sameDay(new Date(2026, 0, 15, 23, 59), date(1, 15))).toBe(true);
    expect(sameDay(date(1, 15), date(1, 16))).toBe(false);
    expect(sameDay(date(1, 15))).toBe(false);
  });

  it("combines disabled days, weekdays and predicates", () => {
    const rules = [date(1, 15), { dayOfWeek: [0, 6] }, (day: Date) => day.getDate() === 20];
    expect(matchesDate(date(1, 15), rules)).toBe(true);
    expect(matchesDate(date(1, 17), rules)).toBe(true);
    expect(matchesDate(date(1, 20), rules)).toBe(true);
    expect(matchesDate(date(1, 16), rules)).toBe(false);
    expect(matchesDate(date(1, 16), true)).toBe(true);
    expect(matchesDate(date(1, 16))).toBe(false);
  });

  it("includes range endpoints but excludes before/after boundaries", () => {
    const range = { from: date(1, 10), to: date(1, 20) };
    expect(matchesDate(date(1, 10), range)).toBe(true);
    expect(matchesDate(date(1, 20), range)).toBe(true);
    expect(matchesDate(date(1, 21), range)).toBe(false);
    const interval = { after: date(1, 10), before: date(1, 20) };
    expect(matchesDate(date(1, 10), interval)).toBe(false);
    expect(matchesDate(date(1, 15), interval)).toBe(true);
    expect(matchesDate(date(1, 20), interval)).toBe(false);
    const outside = { before: date(1, 10), after: date(1, 20) };
    expect(matchesDate(date(1, 9), outside)).toBe(true);
    expect(matchesDate(date(1, 21), outside)).toBe(true);
    expect(matchesDate(date(1, 15), outside)).toBe(false);
  });
});
