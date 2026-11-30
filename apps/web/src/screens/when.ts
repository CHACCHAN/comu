/** 「きょう 14:05」「きのう 9:12」「11月28日 9:12」。 */
export function whenOf(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const time = `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}`;
  const day = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((day(now) - day(at)) / 86_400_000);
  if (days === 0) return `きょう ${time}`;
  if (days === 1) return `きのう ${time}`;
  return `${at.getMonth() + 1}月${at.getDate()}日 ${time}`;
}
