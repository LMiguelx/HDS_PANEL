import { Component, computed, input } from '@angular/core';

/** Un tramo: `color` es un valor CSS (p. ej. `var(--tone-ok)`). */
export interface UiStackedSegment {
  value: number;
  color: string;
  label: string;
}

const ONE_DECIMAL = new Intl.NumberFormat('es-PE', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/**
 * Barra apilada (DESIGN.md §11, md 103 §8): tramos con ancho proporcional a
 * su valor sobre `total` (por defecto, la suma). Lo que falta para el total
 * queda como pista `--faint`. Con `showLabels`, los tramos de más de
 * `labelThreshold` % muestran su porcentaje dentro. Crece desde 0 una vez al
 * aparecer, escalonada; quieta con movimiento reducido.
 */
@Component({
  selector: 'ui-stacked-bar',
  host: { class: 'ui-stacked-bar' },
  template: `
    <div
      class="usb"
      role="img"
      [attr.aria-label]="ariaLabel()"
      [style.height.px]="height()"
      [style.border-radius.px]="radius()"
    >
      @for (s of parts(); track s.label; let i = $index) {
        <span
          class="usb-seg"
          [style.width.%]="s.pct"
          [style.background]="s.color"
          [style.animation-delay.ms]="i * 80"
        >
          @if (showLabels() && s.pct > labelThreshold()) {
            {{ s.text }}
          }
        </span>
      }
    </div>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .usb {
        display: flex;
        gap: 2px;
        overflow: hidden;
        background: var(--faint);
      }
      .usb-seg {
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 0;
        height: 100%;
        overflow: hidden;
        white-space: nowrap;
        /* Contrario al tono: claro sobre tonos oscuros (claro), oscuro sobre tonos claros (oscuro). */
        color: var(--surface);
        font-size: var(--fs-label);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        transform-origin: left;
        animation: usb-grow var(--dur-slow) var(--ease-standard) both;
      }
      @keyframes usb-grow {
        from {
          transform: scaleX(0);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .usb-seg {
          animation: none;
        }
      }
    `,
  ],
})
export class UiStackedBar {
  readonly segments = input.required<UiStackedSegment[]>();
  /** Total contra el que se miden los tramos; por defecto, su suma. */
  readonly total = input<number | null>(null);
  readonly height = input(14);
  readonly showLabels = input(false);
  /** % mínimo de un tramo para mostrar su texto dentro. */
  readonly labelThreshold = input(6);

  protected readonly radius = computed(() => Math.min(this.height() / 2, 8));

  protected readonly parts = computed(() => {
    const segs = this.segments();
    const total = this.total() ?? segs.reduce((a, s) => a + s.value, 0);
    if (total <= 0) return [];
    return segs
      .filter((s) => s.value > 0)
      .map((s) => {
        const pct = (s.value / total) * 100;
        return { ...s, pct, text: `${ONE_DECIMAL.format(pct)} %` };
      });
  });

  protected readonly ariaLabel = computed(() =>
    this.segments()
      .map((s) => `${s.label}: ${s.value}`)
      .join(', '),
  );
}
