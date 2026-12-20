import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';

const SPLASH_MS = 1100;

/**
 * Pantalla breve entre el login y el panel (md 101 §3.8): fondo grafito
 * (--topbar-bg, el mismo que la ventana de Electron al abrir) y la marca de
 * Hispánica con un fundido suave. Navega sola a /dashboard después de
 * SPLASH_MS; si entran aquí sin sesión, authGuard ya manda de vuelta a
 * /login antes de montar este componente.
 * Ruta de imagen relativa: ver nota en login.ts sobre el empaquetado
 * Electron (`file://`).
 */
@Component({
  selector: 'app-splash',
  template: `
    <div class="splash-wrap">
      <img class="splash-mark" src="brand/hispanica-marca.svg" alt="Hispánica Distribuciones" />
    </div>
  `,
  styles: [
    `
      .splash-wrap {
        height: 100dvh;
        display: grid;
        place-items: center;
        background: var(--topbar-bg);
      }
      .splash-mark {
        display: block;
        height: calc(var(--sp-10) * 2); /* 80 px; ancho automático, nunca se estira */
        width: auto;
        animation: splash-fade-in var(--dur-slow) var(--ease-standard);
      }
      @keyframes splash-fade-in {
        from {
          opacity: 0;
          transform: scale(0.96);
        }
      }
    `,
  ],
})
export class SplashPage {
  private router = inject(Router);

  constructor() {
    setTimeout(() => void this.router.navigateByUrl('/dashboard'), SPLASH_MS);
  }
}
