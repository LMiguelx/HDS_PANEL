import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

const CYCLE_MS = 12_000;
/** Parte del ciclo en que la ruta se dibuja y el camión la recorre. */
const DRAW_END = 0.58;
const FADE_START = 0.85;
const FADE_LENGTH = 0.1;

let nextId = 0;

/**
 * Mapa animado del panel de marca del login (md 102 §3.4): la ruta del día
 * se dibuja del almacén a cada bodega y el camión la recorre. La ruta y las
 * entregas son animaciones CSS; el camión sigue a la ruta con
 * `getPointAtLength` en `requestAnimationFrame`, leyendo el tiempo de la
 * animación de la ruta para ir siempre sincronizado (también tras una pausa).
 * Se pausa con la ventana oculta, se detiene al destruirse y queda quieto y
 * completo con movimiento reducido. Decorativo: aria-hidden.
 */
@Component({
  selector: 'app-login-route-map',
  templateUrl: './login-route-map.html',
  styleUrl: './login-route-map.scss',
  host: { 'aria-hidden': 'true' },
})
export class LoginRouteMap {
  private document = inject(DOCUMENT);

  protected readonly gradientId = `login-route-g-${nextId++}`;
  protected readonly running = signal(false);
  protected readonly paused = signal(false);
  protected readonly still = signal(false);

  private route = viewChild.required<ElementRef<SVGPathElement>>('route');
  private truck = viewChild.required<ElementRef<SVGGElement>>('truck');
  private frame = 0;

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const motion = this.document.defaultView?.matchMedia('(prefers-reduced-motion: reduce)');
      const applyMotion = () => (motion?.matches ? this.stayStill() : this.start());
      const onVisibility = () => this.setPaused(this.document.hidden);

      applyMotion();
      motion?.addEventListener('change', applyMotion);
      this.document.addEventListener('visibilitychange', onVisibility);

      destroyRef.onDestroy(() => {
        this.stopFrames();
        motion?.removeEventListener('change', applyMotion);
        this.document.removeEventListener('visibilitychange', onVisibility);
      });
    });
  }

  /** Reinicia el ciclo desde cero (lo usa el login al ocultarse el splash). */
  restart(): void {
    if (this.still()) return;
    this.running.set(false);
    this.stopFrames();
    // Un frame sin la clase `run` para que las animaciones CSS vuelvan a 0.
    requestAnimationFrame(() => this.start());
  }

  private start(): void {
    this.still.set(false);
    this.running.set(true);
    this.setPaused(this.document.hidden);
  }

  private stayStill(): void {
    this.stopFrames();
    this.running.set(false);
    this.still.set(true);
    const path = this.route().nativeElement;
    this.placeTruck(path.getTotalLength(), 1);
  }

  private setPaused(paused: boolean): void {
    this.paused.set(paused);
    this.stopFrames();
    if (!paused && this.running()) this.frame = requestAnimationFrame(() => this.tick());
  }

  private tick(): void {
    const path = this.route().nativeElement;
    const animation = path.getAnimations()[0];
    const time = Number(animation?.currentTime ?? 0);
    const t = (time % CYCLE_MS) / CYCLE_MS;
    const drawn = Math.min(t / DRAW_END, 1);
    const opacity = t < FADE_START ? 1 : Math.max(0, 1 - (t - FADE_START) / FADE_LENGTH);
    this.placeTruck(drawn * path.getTotalLength(), opacity);
    this.frame = requestAnimationFrame(() => this.tick());
  }

  private placeTruck(length: number, opacity: number): void {
    const point = this.route().nativeElement.getPointAtLength(length);
    const truck = this.truck().nativeElement;
    truck.setAttribute('transform', `translate(${point.x} ${point.y})`);
    truck.style.opacity = String(opacity);
  }

  private stopFrames(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
