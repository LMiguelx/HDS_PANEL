import { matchesSearch, searchKey } from './search-text';

describe('search-text', () => {
  it('quita tildes y mayúsculas', () => {
    expect(searchKey('  NESTLÉ Perú ')).toBe('nestle peru');
  });

  it('encuentra sin importar tildes ni mayúsculas', () => {
    expect(matchesSearch('NESTLÉ', 'nestle')).toBe(true);
    expect(matchesSearch('Doña Gusta', 'DONA')).toBe(true);
    expect(matchesSearch('ALICORP', 'gloria')).toBe(false);
  });

  it('una búsqueda vacía coincide con todo', () => {
    expect(matchesSearch('QUIMPAC S.A.', '   ')).toBe(true);
  });
});
