import { dateText, timeText, todayIso, weekdayDateText, weekdayShortDateText } from './date';

describe('date', () => {
  it('todayIso usa la fecha local', () => {
    expect(todayIso(new Date(2026, 11, 19, 23, 30))).toBe('2026-12-19');
  });

  it('formatea fechas en español', () => {
    expect(dateText('2026-12-19')).toBe('19/12/2026');
    expect(weekdayDateText('2026-12-19')).toBe('sábado 19/12/2026');
    expect(weekdayShortDateText('2026-12-12')).toBe('sábado 12/12');
  });

  it('formatea la hora en 24 h', () => {
    expect(timeText(new Date(2026, 11, 19, 9, 5))).toBe('09:05');
  });
});
