function key(year: number, month: number, day: number): string {
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
}

/** Only instants use the device zone. Stored keys are already calendar dates. */
export function localDayKey(date: Date): string {
  return key(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/** UTC fields keep arithmetic on plain dates independent of DST. */
export function shiftDay(day: string, offset: number): string {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return key(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** After a westward move or UTC upgrade, finish the open day before starting another. */
export function practiceDay(today: string, lastActiveDate: string): string {
  return lastActiveDate > today && lastActiveDate === shiftDay(today, 1) ? lastActiveDate : today;
}
