import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { UiBrandMark } from '../../shared/ui/brand-mark/brand-mark';

/**
 * Lo que dura la transición: la marca se arma (≈ 860 ms) y la barra termina
 * de llenarse (720 ms + 700 ms). Con movimiento reducido dura lo mismo,
 * quieta, igual que el splash de arranque.
 */
const SPLASH_MS = 1500;

/**
 * Transición entre el login y el panel (md 102 §3.8): el mismo splash del
 * arranque (§3.1) sobre grafito (--topbar-bg, el fondo de la ventana de
 * Electron) y después Inicio con el fundido de cambio de ruta (View
 * Transitions, styles.scss). Si entran aquí sin sesión, authGuard ya manda
 * de vuelta a /login antes de montar este componente.
 */
@Component({
  selector: 'app-splash',
  imports: [UiBrandMark],
  template: `
    <div class="splash" role="status" aria-label="Entrando al panel">
      <ui-brand-mark class="splash-mark" [assemble]="true" />
      <div class="splash-bar"><i></i></div>
      <p class="splash-text">Panel de Supervisión</p>
    </div>
  `,
  styles: [
    `
      .splash {
        height: 100dvh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 22px; /* md 102 §3.1 */
        background: var(--topbar-bg);
        font-family: var(--font-sans);
      }
      .splash-mark {
        width: 88px;
        height: 88px;
      }
      .splash-bar {
        width: 140px;
        height: 3px;
        border-radius: 3px;
        background: var(--topbar-line);
        overflow: hidden;
      }
      .splash-bar i {
        display: block;
        height: 100%;
        transform: scaleX(0);
        transform-origin: left;
        background: var(--brand-stripe);
        animation: splash-carga 700ms var(--ease-standard) 720ms forwards;
      }
      .splash-text {
        margin: 0;
        font-size: var(--fs-label);
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--topbar-ink-faint);
        opacity: 0;
        animation: splash-fade 400ms var(--ease-standard) 700ms forwards;
      }
      @keyframes splash-carga {
        to {
          transform: scaleX(1);
        }
      }
      @keyframes splash-fade {
        to {
          opacity: 1;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .splash-bar i,
        .splash-text {
          animation: none;
          opacity: 1;
          transform: none;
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
