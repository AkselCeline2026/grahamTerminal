export const DAY_MS = 86_400_000;

export function dateOnly(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : undefined;
}

export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function portfolioDate(value: unknown): string | undefined {
  const date = dateOnly(value);
  return date && date <= localToday() ? date : undefined;
}

export function formatDateOnly(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}
