export type DateMatcher =
  | boolean
  | Date
  | readonly Date[]
  | ((date: Date) => boolean)
  | {
      before?: Date;
      after?: Date;
      from?: Date;
      to?: Date;
      dayOfWeek?: readonly number[];
    };

export const dayKey = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
export const sameDay = (left: Date, right?: Date) =>
  right !== undefined && dayKey(left) === dayKey(right);
export const calendarDays = (month: Date) => {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = start.getDay();
  return Array.from(
    { length: 42 },
    (_, index) => new Date(start.getFullYear(), start.getMonth(), index - offset + 1),
  );
};
export const matchesDate = (
  date: Date,
  matcher?: DateMatcher | readonly DateMatcher[],
): boolean => {
  if (matcher === undefined || matcher === false) return false;
  if (matcher === true) return true;
  if (matcher instanceof Date) return sameDay(date, matcher);
  if (typeof matcher === "function") return matcher(date);
  if (Array.isArray(matcher)) return matcher.some((entry) => matchesDate(date, entry));
  const rule = matcher as Exclude<
    DateMatcher,
    boolean | Date | readonly Date[] | ((date: Date) => boolean)
  >;
  const day = dayKey(date);
  if (rule.dayOfWeek?.includes(date.getDay())) return true;
  if (rule.from && rule.to) return day >= dayKey(rule.from) && day <= dayKey(rule.to);
  if (rule.before && rule.after) {
    return dayKey(rule.after) < dayKey(rule.before)
      ? day > dayKey(rule.after) && day < dayKey(rule.before)
      : day > dayKey(rule.after) || day < dayKey(rule.before);
  }
  return Boolean(
    (rule.before && day < dayKey(rule.before)) || (rule.after && day > dayKey(rule.after)),
  );
};
