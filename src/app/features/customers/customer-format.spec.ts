import { lastOrderAtText } from './customer-format';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
function isoAt(date: Date, hours: number, minutes: number): string {
  const d = new Date(date);
  d.setHours(hours, minutes, 0, 0);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hours)}:${pad(minutes)}:00`;
}

describe('lastOrderAtText', () => {
  it('null → "Sin pedidos"', () => {
    expect(lastOrderAtText(null)).toBe('Sin pedidos');
  });

  it('hoy → "Hoy hh:mm"', () => {
    expect(lastOrderAtText(isoAt(new Date(), 10, 32))).toBe('Hoy 10:32');
  });

  it('ayer → "Ayer hh:mm"', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(lastOrderAtText(isoAt(yesterday, 18, 5))).toBe('Ayer 18:05');
  });

  it('más antiguo → dd/MM/yyyy', () => {
    expect(lastOrderAtText('2026-01-15T09:00:00')).toBe('15/01/2026');
  });
});
