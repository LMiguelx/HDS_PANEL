import {
  BOOT_SPLASH_FADE_MS,
  BOOT_SPLASH_ID,
  bootSplashDelay,
  hideBootSplash,
} from './boot-splash';

describe('bootSplashDelay', () => {
  it('espera lo que falta para el mínimo de 1.2 s', () => {
    expect(bootSplashDelay(200)).toBe(1000);
  });

  it('no espera si ya pasó el mínimo', () => {
    expect(bootSplashDelay(1200)).toBe(0);
    expect(bootSplashDelay(5000)).toBe(0);
  });
});

describe('hideBootSplash', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = `<div id="${BOOT_SPLASH_ID}"></div>`;
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  const splash = () => document.getElementById(BOOT_SPLASH_ID);

  it('no se oculta antes del mínimo; luego hace el fundido y se elimina', () => {
    hideBootSplash(document, 400);

    vi.advanceTimersByTime(799);
    expect(splash()?.classList.contains('hide')).toBe(false);

    vi.advanceTimersByTime(1);
    expect(splash()?.classList.contains('hide')).toBe(true);

    vi.advanceTimersByTime(BOOT_SPLASH_FADE_MS);
    expect(splash()).toBeNull();
  });

  it('si ya pasó el mínimo, se oculta enseguida', () => {
    hideBootSplash(document, 3000);
    vi.advanceTimersByTime(0);
    expect(splash()?.classList.contains('hide')).toBe(true);
  });

  it('no hace nada si el splash ya no está', () => {
    document.body.innerHTML = '';
    expect(() => hideBootSplash(document, 0)).not.toThrow();
  });

  it('una segunda llamada no reinicia el ocultado', () => {
    hideBootSplash(document, 0);
    vi.advanceTimersByTime(1000);
    hideBootSplash(document, 0);
    vi.advanceTimersByTime(200);
    expect(splash()?.classList.contains('hide')).toBe(true);
  });
});
