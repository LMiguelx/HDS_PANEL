import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

/** Un punto del eje X: el valor de hoy (`null` = todavía no hay dato) y el de comparación. */
export interface TrendPoint {
  label: string;
  current: number | null;
  comparison: number;
}

const PAD_LEFT = 64;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 30;
const FALLBACK_WIDTH = 640;
/** Techo del eje Y: 8 % por encima del máximo (md 103 §6.3). */
const CEILING = 1.08;

let seq = 0;

/** `30000` → `S/ 30 k`. */
function defaultYAxis(v: number): string {
  if (v >= 1000) return `S/ ${Math.round(v / 1000)} k`;
  return `S/ ${Math.round(v)}`;
}

/**
 * Tendencia de una serie contra su comparación (md 103 §6.3, DESIGN.md §16).
 * Se creó aparte de `ui-line-chart` porque cambia casi todo su aspecto
 * (comparación gris punteada, relleno degradado, marca "Ahora", tooltip
 * grafito, techo al 108 %) y sus tres usos mensuales no deben moverse.
 * Mide el ancho real con `ResizeObserver` y dibuja 1:1: el texto nunca se
 * estira. Hoy se corta en el último punto con dato.
 */
@Component({
  selector: 'ui-trend-chart',
  template: `
    <div class="utc" #host [style.height.px]="height()">
      <svg
        [attr.width]="width()"
        [attr.height]="height()"
        [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
        role="img"
        [attr.aria-label]="ariaLabel()"
      >
        <defs>
          <linearGradient [attr.id]="fillId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" class="utc-fill-top" />
            <stop offset="1" class="utc-fill-bottom" />
          </linearGradient>
        </defs>

        @for (t of yTicks(); track t.value) {
          <line class="utc-grid" [attr.x1]="padLeft" [attr.x2]="width() - padRight" [attr.y1]="t.y" [attr.y2]="t.y" />
          <text class="utc-ytick" [attr.x]="padLeft - 10" [attr.y]="t.y + 4">{{ t.text }}</text>
        }
        @for (p of points(); track $index) {
          @if ($index % 2 === 0) {
            <text class="utc-xtick" [attr.x]="xFor($index)" [attr.y]="height() - 8">{{ p.label }}</text>
          }
        }

        @if (nowX(); as nx) {
          <line class="utc-now" [attr.x1]="nx" [attr.x2]="nx" [attr.y1]="padTop" [attr.y2]="height() - padBottom" />
          <text class="utc-now-text" [attr.x]="nx + 6" [attr.y]="padTop + 12">Ahora</text>
        }

        <path class="utc-compare" [attr.d]="comparePath()" />
        @if (areaPath()) {
          <path class="utc-area" [attr.d]="areaPath()" [attr.fill]="'url(#' + fillId + ')'" />
        }
        <path class="utc-current" pathLength="1" [attr.d]="currentPath()" />
        @if (lastPoint(); as lp) {
          <circle class="utc-end" [attr.cx]="lp.x" [attr.cy]="lp.y" r="5" />
        }

        @if (hover(); as h) {
          <line class="utc-guide" [attr.x1]="h.x" [attr.x2]="h.x" [attr.y1]="padTop" [attr.y2]="height() - padBottom" />
        }
        <rect
          class="utc-hit"
          [attr.x]="padLeft"
          [attr.y]="padTop"
          [attr.width]="plotWidth()"
          [attr.height]="plotHeight()"
          (mousemove)="onMove($event)"
          (mouseleave)="hoverIndex.set(null)"
        />
      </svg>

      @if (hover(); as h) {
        <div class="utc-tip" [style.left.px]="h.x" [style.top.px]="h.y">
          <b>{{ h.label }}</b>
          <div class="utc-tip-row">
            <span>{{ currentName() }}</span><span>{{ h.current }}</span>
          </div>
          <div class="utc-tip-row">
            <span>{{ comparisonName() }}</span><span>{{ h.comparison }}</span>
          </div>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .utc {
        position: relative;
        width: 100%;
      }
      svg {
        display: block;
        overflow: visible;
      }
      .utc-grid {
        stroke: var(--chart-grid);
      }
      .utc-ytick,
      .utc-xtick {
        font-size: var(--fs-label);
        fill: var(--ink-muted);
        font-variant-numeric: tabular-nums;
      }
      .utc-ytick {
        text-anchor: end;
      }
      .utc-xtick {
        text-anchor: middle;
      }
      .utc-now {
        stroke: var(--divider);
        stroke-dasharray: 3 4;
      }
      .utc-now-text {
        font-size: var(--fs-label);
        font-weight: 600;
        fill: var(--ink-muted);
      }
      .utc-compare {
        fill: none;
        stroke: var(--chart-other);
        stroke-width: 2;
        stroke-dasharray: 5 5;
      }
      .utc-fill-top {
        stop-color: var(--chart-series-1);
        stop-opacity: 0.22;
      }
      .utc-fill-bottom {
        stop-color: var(--chart-series-1);
        stop-opacity: 0;
      }
      /* Una sola vez al aparecer (md 103 §7): la línea de hoy se dibuja en 900 ms,
         el relleno y el punto final aparecen con fundido. Al refrescar no se repite. */
      .utc-area {
        animation: utc-fade var(--dur-slow) var(--ease-standard) 450ms both;
      }
      @keyframes utc-draw {
        from {
          stroke-dashoffset: 1;
        }
        to {
          stroke-dashoffset: 0;
        }
      }
      @keyframes utc-fade {
        from {
          opacity: 0;
        }
      }
      .utc-current {
        fill: none;
        stroke: var(--chart-series-1);
        stroke-width: 3;
        stroke-linejoin: round;
        stroke-linecap: round;
        stroke-dasharray: 1;
        animation: utc-draw 900ms var(--ease-standard) both;
      }
      .utc-end {
        animation: utc-fade var(--dur-base) var(--ease-standard) 850ms both;
        fill: var(--chart-series-1);
        stroke: var(--surface);
        stroke-width: 2;
      }
      @media (prefers-reduced-motion: reduce) {
        .utc-current,
        .utc-area,
        .utc-end {
          animation: none;
        }
      }
      .utc-guide {
        stroke: var(--divider);
      }
      .utc-hit {
        fill: transparent;
      }
      .utc-tip {
        position: absolute;
        pointer-events: none;
        transform: translate(-50%, -110%);
        padding: var(--sp-2) var(--sp-3);
        border-radius: var(--radius-control);
        background: var(--topbar-bg);
        color: var(--topbar-ink);
        box-shadow: var(--elev-menu);
        font-size: var(--fs-label);
        white-space: nowrap;
        z-index: 2;
      }
      .utc-tip b {
        font-size: var(--fs-meta);
      }
      .utc-tip-row {
        display: flex;
        justify-content: space-between;
        gap: var(--sp-4);
        font-variant-numeric: tabular-nums;
      }
    `,
  ],
})
export class UiTrendChart {
  readonly points = input.required<TrendPoint[]>();
  readonly currentName = input('Hoy');
  readonly comparisonName = input('Comparación');
  /** Índice en `points` de la marca "Ahora"; `null` = sin marca. */
  readonly nowIndex = input<number | null>(null);
  readonly height = input(260);
  readonly valueFormatter = input<(v: number) => string>((v) => String(v));
  readonly yAxisFormatter = input<(v: number) => string>(defaultYAxis);

  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly padTop = PAD_TOP;
  protected readonly padBottom = PAD_BOTTOM;
  protected readonly fillId = `ui-trend-fill-${++seq}`;

  private host = viewChild<ElementRef<HTMLDivElement>>('host');
  private containerWidth = signal(FALLBACK_WIDTH);
  protected readonly width = computed(() => Math.max(320, Math.round(this.containerWidth())));
  protected readonly plotWidth = computed(() => this.width() - PAD_LEFT - PAD_RIGHT);
  protected readonly plotHeight = computed(() => this.height() - PAD_TOP - PAD_BOTTOM);
  protected readonly hoverIndex = signal<number | null>(null);

  private readonly max = computed(() => {
    let max = 0;
    for (const p of this.points()) max = Math.max(max, p.comparison, p.current ?? 0);
    return max * CEILING || 1;
  });

  protected readonly yTicks = computed(() => {
    const fmt = this.yAxisFormatter();
    return [0, 1, 2, 3, 4].map((i) => {
      const value = (this.max() * i) / 4;
      return { value, y: this.yFor(value), text: fmt(value) };
    });
  });

  protected readonly comparePath = computed(() =>
    this.points()
      .map((p, i) => `${i ? 'L' : 'M'}${this.xFor(i)},${this.yFor(p.comparison)}`)
      .join(' '),
  );

  /** Puntos de hoy hasta el último con dato. */
  private readonly currentXY = computed(() => {
    const out: { x: number; y: number }[] = [];
    this.points().forEach((p, i) => {
      if (p.current != null) out.push({ x: this.xFor(i), y: this.yFor(p.current) });
    });
    return out;
  });
  protected readonly currentPath = computed(() =>
    this.currentXY()
      .map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`)
      .join(' '),
  );
  protected readonly areaPath = computed(() => {
    const xy = this.currentXY();
    if (xy.length < 2) return '';
    const base = this.yFor(0);
    return `${this.currentPath()} L${xy[xy.length - 1].x},${base} L${xy[0].x},${base} Z`;
  });
  protected readonly lastPoint = computed(() => this.currentXY().at(-1) ?? null);
  protected readonly nowX = computed(() => {
    const i = this.nowIndex();
    return i == null || i < 0 || i >= this.points().length ? null : this.xFor(i);
  });

  protected readonly hover = computed(() => {
    const i = this.hoverIndex();
    const p = i == null ? null : this.points()[i];
    if (i == null || !p) return null;
    const fmt = this.valueFormatter();
    const top = Math.min(this.yFor(p.comparison), p.current == null ? Infinity : this.yFor(p.current));
    return {
      x: this.xFor(i),
      y: top,
      label: p.label,
      current: p.current == null ? '—' : fmt(p.current),
      comparison: fmt(p.comparison),
    };
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.host()?.nativeElement;
      if (!el) return;
      const update = (w: number) => w > 0 && this.containerWidth.set(w);
      update(el.clientWidth);
      const ro = new ResizeObserver((entries) => update(entries[0].contentRect.width));
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
    });
  }

  protected xFor(i: number): number {
    const n = this.points().length;
    return n <= 1 ? PAD_LEFT + this.plotWidth() / 2 : PAD_LEFT + (this.plotWidth() * i) / (n - 1);
  }

  private yFor(v: number): number {
    return PAD_TOP + this.plotHeight() * (1 - v / this.max());
  }

  /** Se pega a la hora más cercana. */
  protected onMove(ev: MouseEvent): void {
    const rect = (ev.currentTarget as SVGRectElement).ownerSVGElement!.getBoundingClientRect();
    const n = this.points().length;
    if (n < 2) return;
    const px = ev.clientX - rect.left;
    const i = Math.round(((px - PAD_LEFT) / this.plotWidth()) * (n - 1));
    this.hoverIndex.set(Math.max(0, Math.min(n - 1, i)));
  }

  protected ariaLabel(): string {
    return `Gráfico: ${this.currentName()} contra ${this.comparisonName()}`;
  }
}
