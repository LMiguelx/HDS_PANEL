import {
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

/** Un arco: `color` es un valor CSS (p. ej. `var(--tone-ok)`). */
export interface UiRingSegment {
  value: number;
  color: string;
}

/**
 * Anillo de avance (md 104 §6.5, §8): arcos consecutivos sobre una pista
 * `--faint` y, en el centro, el % que suman los arcos sobre `total`
 * (28/700) con su `label` debajo. Los arcos se dibujan una vez al aparecer,
 * escalonados 120 ms; cuando cambian los valores, crecen desde el anterior.
 * Quieto con movimiento reducido.
 */
@Component({
  selector: 'ui-progress-ring',
  template: `
    <div class="upr" [style.width.px]="size()" [style.height.px]="size()">
      <svg [attr.viewBox]="'0 0 ' + size() + ' ' + size()" aria-hidden="true">
        <circle
          class="upr-track"
          [attr.cx]="center()"
          [attr.cy]="center()"
          [attr.r]="radius()"
          [attr.stroke-width]="stroke()"
        />
        @for (a of arcs(); track $index; let i = $index) {
          <circle
            class="upr-arc"
            [attr.cx]="center()"
            [attr.cy]="center()"
            [attr.r]="radius()"
            [attr.stroke-width]="stroke()"
            [style.stroke]="a.color"
            [style.stroke-dasharray]="a.length + ' ' + circumference()"
            [style.stroke-dashoffset]="-a.offset"
            [style.transition-delay.ms]="firstDraw() ? i * 120 : 0"
          />
        }
      </svg>
      <div class="upr-center">
        <b>{{ percentText() }}</b>
        @if (label()) {
          <span>{{ label() }}</span>
        }
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        display: inline-block;
        flex: none;
      }
      .upr {
        position: relative;
      }
      svg {
        display: block;
        width: 100%;
        height: 100%;
        transform: rotate(-90deg);
      }
      circle {
        fill: none;
      }
      .upr-track {
        stroke: var(--faint);
      }
      .upr-arc {
        transition:
          stroke-dasharray 1200ms var(--ease-standard),
          stroke-dashoffset 1200ms var(--ease-standard);
      }
      .upr-center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
      }
      .upr-center b {
        font-size: var(--fs-metric);
        font-weight: 700;
        line-height: 1;
        font-variant-numeric: tabular-nums;
      }
      .upr-center span {
        margin-top: var(--sp-1);
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      @media (prefers-reduced-motion: reduce) {
        .upr-arc {
          transition: none;
        }
      }
    `,
  ],
})
export class UiProgressRing {
  readonly segments = input.required<UiRingSegment[]>();
  /** Total contra el que se miden los arcos; por defecto, su suma. */
  readonly total = input<number | null>(null);
  /** Texto bajo el %, p. ej. "atendido". */
  readonly label = input('');
  readonly size = input(132);
  readonly stroke = input(14);

  private injector = inject(Injector);

  protected readonly center = computed(() => this.size() / 2);
  protected readonly radius = computed(() => (this.size() - this.stroke()) / 2);
  protected readonly circumference = computed(() => 2 * Math.PI * this.radius());

  private readonly sum = computed(() =>
    this.segments().reduce((a, s) => a + Math.max(0, s.value), 0),
  );
  private readonly base = computed(() => this.total() ?? this.sum());

  protected readonly percentText = computed(() => {
    const base = this.base();
    return `${base > 0 ? Math.round((this.sum() / base) * 100) : 0}%`;
  });

  /** Hasta el primer dibujo, los arcos miden 0; luego crecen a su valor. */
  private readonly drawn = signal(false);
  protected readonly firstDraw = signal(true);

  protected readonly arcs = computed(() => {
    const base = this.base();
    const c = this.circumference();
    const drawn = this.drawn();
    let offset = 0;
    return this.segments().map((s) => {
      const length = drawn && base > 0 ? (c * Math.max(0, s.value)) / base : 0;
      const arc = { color: s.color, length, offset };
      offset += length;
      return arc;
    });
  });

  constructor() {
    effect(() => {
      this.segments();
      untracked(() => {
        if (this.drawn()) return;
        afterNextRender(
          () =>
            requestAnimationFrame(() => {
              this.drawn.set(true);
              // Tras el primer dibujo, sin escalonado: los refrescos crecen juntos.
              setTimeout(() => this.firstDraw.set(false), 1200 + 120 * this.segments().length);
            }),
          { injector: this.injector },
        );
      });
    });
  }
}
