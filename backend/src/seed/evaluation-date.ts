const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function evaluationDateAtOffset(value: string, dayOffset: number): Date {
  const match = ISO_DATE.exec(value);
  if (!match) {
    throw new Error('Evaluation date must use YYYY-MM-DD format');
  }
  if (!Number.isInteger(dayOffset)) {
    throw new Error('Evaluation date offset must be a whole number');
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(0);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCFullYear(year, month - 1, day);

  if (
    start.getUTCFullYear() !== year ||
    start.getUTCMonth() !== month - 1 ||
    start.getUTCDate() !== day
  ) {
    throw new Error('Evaluation date is invalid');
  }

  const date = new Date(start.getTime() + dayOffset * 24 * 60 * 60 * 1000);
  if (!Number.isFinite(date.getTime())) {
    throw new Error('Evaluation date offset is out of range');
  }
  return date;
}
