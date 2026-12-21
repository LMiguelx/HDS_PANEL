import { Component, input } from '@angular/core';

/** En ruta (índigo), abierta esperando en el almacén (gris) o liquidada junto a la meta (verde). */
export type DeliveryTruckState = 'route' | 'waiting' | 'parked';

let seq = 0;

/**
 * Camión de los carriles del Inicio de reparto (md 104 §6.3), dibujo del
 * prototipo (`truckSvg()`), 46×30: caja con la franja del degradado del
 * logo, cabina más oscura, ventana clara y dos ruedas con buje.
 * - `moving`: las ruedas giran (500 ms por vuelta) mientras se desplaza.
 * - `sway`: detenido en ruta, se mece 1.5 px en bucle lento (1.8 s).
 * Quieto con movimiento reducido. Es propio de reparto: no va en shared/ui.
 */
@Component({
  selector: 'app-delivery-truck',
  host: {
    '[class.moving]': 'moving()',
    '[class.sway]': 'sway() && !moving()',
    '[attr.data-state]': 'state()',
  },
  template: `
    <svg viewBox="0 0 46 30" aria-hidden="true">
      <defs>
        <linearGradient [attr.id]="stripeId" x1="0" x2="1">
          <stop offset="0" class="s1" />
          <stop offset=".4" class="s2" />
          <stop offset=".6" class="s3" />
          <stop offset=".8" class="s4" />
          <stop offset="1" class="s5" />
        </linearGradient>
      </defs>
      <rect class="body" x="1" y="4" width="28" height="17" rx="3" />
      <rect x="3" y="16" width="24" height="2.5" rx="1" [attr.fill]="'url(#' + stripeId + ')'" />
      <path class="cab" d="M29 9h8.5c1.2 0 2.2.6 2.8 1.6l3.4 5.4c.2.4.3.8.3 1.2V21H29z" />
      <path class="win" d="M31 11h6.2c.6 0 1 .3 1.3.8l2.2 3.7H31z" />
      <g class="rot">
        <circle class="wheel" cx="9" cy="23" r="4.6" />
        <rect class="hub" x="8.2" y="19.5" width="1.6" height="7" rx=".8" />
      </g>
      <g class="rot">
        <circle class="wheel" cx="36" cy="23" r="4.6" />
        <rect class="hub" x="35.2" y="19.5" width="1.6" height="7" rx=".8" />
      </g>
    </svg>
  `,
  styles: [
    `
      :host {
        display: block;
        width: 46px;
        height: 30px;
      }
      svg {
        display: block;
        width: 46px;
        height: 30px;
        overflow: visible;
      }
      .body {
        fill: var(--accent);
      }
      :host([data-state='waiting']) .body {
        fill: var(--chart-other);
      }
      :host([data-state='parked']) .body {
        fill: var(--tone-ok);
      }
      .cab {
        fill: var(--truck-cab);
      }
      .win {
        fill: var(--truck-window);
      }
      .wheel {
        fill: var(--truck-wheel);
        stroke: var(--surface);
        stroke-width: 1.5;
      }
      .hub {
        fill: var(--truck-hub);
      }
      .s1 {
        stop-color: var(--brand-magenta);
      }
      .s2 {
        stop-color: var(--brand-orange);
      }
      .s3 {
        stop-color: var(--brand-peach);
      }
      .s4 {
        stop-color: var(--brand-indigo);
      }
      .s5 {
        stop-color: var(--brand-green);
      }
      :host(.moving) .rot {
        animation: dt-spin 500ms linear infinite;
        transform-box: fill-box;
        transform-origin: center;
      }
      :host(.sway) svg {
        animation: dt-sway 1.8s ease-in-out infinite;
      }
      @keyframes dt-spin {
        to {
          transform: rotate(360deg);
        }
      }
      @keyframes dt-sway {
        50% {
          transform: translateY(-1.5px);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        :host(.moving) .rot,
        :host(.sway) svg {
          animation: none;
        }
      }
    `,
  ],
})
export class DeliveryTruck {
  readonly state = input<DeliveryTruckState>('route');
  readonly moving = input(false);
  readonly sway = input(false);

  protected readonly stripeId = `dt-stripe-${seq++}`;
}
