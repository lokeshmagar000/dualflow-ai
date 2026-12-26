/** Dates and times in Nepal time, wherever the server or your phone is. */
const NEPAL = "Asia/Kathmandu";

/** "1:05 AM" */
export function clockText(iso: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: NEPAL, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

/** The calendar day in Nepal as "2026-12-26" (easy to compare and to sort). */
export function dayKey(d: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: NEPAL }).format(new Date(d));
}

/** "Sat 26 Dec" */
export function shortDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso)).replace(",", "");
}

/** "Saturday 26 December" */
export function longDay(iso: string | Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(",", "");
}

/** The hour of the day in Nepal, 0 to 23. */
export function nepalHour(d: Date | string = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: NEPAL, hour: "2-digit", hourCycle: "h23" }).format(new Date(d)));
}

/** 222 -> "3 min 42 s", 25 -> "25 s" */
export function lengthText(seconds: number): string {
  const s = Math.round(seconds);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}
