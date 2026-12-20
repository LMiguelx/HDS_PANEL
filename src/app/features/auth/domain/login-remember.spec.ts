import {
  HISPANICA_RUC,
  clearRememberedLogin,
  readRememberedLogin,
  saveRememberedLogin,
} from './login-remember';

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => Array.from(data.keys())[i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('login-remember', () => {
  let storage: Storage;
  beforeEach(() => (storage = memoryStorage()));

  it('sin nada guardado devuelve null', () => {
    expect(readRememberedLogin(storage)).toBeNull();
  });

  it('guarda el usuario y no el RUC si es el de Hispánica', () => {
    saveRememberedLogin('mrojas', HISPANICA_RUC, storage);
    expect(readRememberedLogin(storage)).toEqual({ username: 'mrojas', ruc: null });
  });

  it('guarda el RUC si se cambió', () => {
    saveRememberedLogin('mrojas', '20123456789', storage);
    expect(readRememberedLogin(storage)).toEqual({ username: 'mrojas', ruc: '20123456789' });
  });

  it('nunca guarda la contraseña ni otros datos', () => {
    saveRememberedLogin('mrojas', HISPANICA_RUC, storage);
    const raw = storage.getItem('hds.login.remember') ?? '';
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(['ruc', 'username']);
  });

  it('borrar deja todo vacío', () => {
    saveRememberedLogin('mrojas', HISPANICA_RUC, storage);
    clearRememberedLogin(storage);
    expect(readRememberedLogin(storage)).toBeNull();
  });

  it('ignora datos corruptos o un RUC inválido', () => {
    storage.setItem('hds.login.remember', '{no es json');
    expect(readRememberedLogin(storage)).toBeNull();
    storage.setItem('hds.login.remember', JSON.stringify({ username: 'a', ruc: '123' }));
    expect(readRememberedLogin(storage)).toEqual({ username: 'a', ruc: null });
  });

  it('si el almacenamiento falla, no rompe', () => {
    const broken = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    expect(readRememberedLogin(broken)).toBeNull();
    expect(() => saveRememberedLogin('a', HISPANICA_RUC, broken)).not.toThrow();
    expect(() => clearRememberedLogin(broken)).not.toThrow();
  });
});
