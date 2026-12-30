import { addDays, dayOf, isTradingDay, NY, zoned } from '../core/time.ts';
export function untilOpen(now: number) {
  let day = dayOf(now, NY);
  while (!isTradingDay(day) || zoned(day, '09:30', NY) < now) day = addDays(day, 1);
  const s = Math.ceil((zoned(day, '09:30', NY) - now) / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(n => String(n).padStart(2, '0')).join(':');
}
