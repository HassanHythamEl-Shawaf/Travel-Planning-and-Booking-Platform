import { evaluationDateAtOffset } from './evaluation-date';

describe('evaluationDateAtOffset', () => {
  it('creates UTC dates for offsets across month boundaries', () => {
    expect(evaluationDateAtOffset('2026-12-12', 5).toISOString()).toBe(
      '2026-12-17T00:00:00.000Z',
    );
    expect(evaluationDateAtOffset('2026-12-12', 20).toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });

  it('rejects invalid date strings and fractional offsets', () => {
    expect(() => evaluationDateAtOffset('2026-02-29', 0)).toThrow(
      'Evaluation date is invalid',
    );
    expect(() => evaluationDateAtOffset('2026-02-29', 5)).toThrow(
      'Evaluation date is invalid',
    );
    expect(() => evaluationDateAtOffset('2026/12/12', 0)).toThrow(
      'Evaluation date must use YYYY-MM-DD format',
    );
    expect(() => evaluationDateAtOffset('2026-12-12', 1.5)).toThrow(
      'Evaluation date offset must be a whole number',
    );
  });
});
