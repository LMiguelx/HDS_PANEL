import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { UiButton } from '../../shared/ui/button/button';
import { UiField } from '../../shared/ui/field/field';
import { AuthService } from '../../core/auth/auth';

const RUC_KEY = 'hds.ruc';

/**
 * Login — sistema v2 (DESIGN.md §1.2, md 101 §3.8): fondo con el degradado
 * de marca, logo blanco centrado y la tarjeta del formulario en --surface
 * (sigue el tema claro/oscuro como el resto del panel).
 * La imagen usa ruta relativa a propósito: esta app también se empaqueta
 * como .exe con Electron y se carga con `file://`, donde una ruta que
 * empieza con "/" no resuelve.
 */
@Component({
  selector: 'app-login',
  imports: [UiButton, UiField],
  template: `
    <div class="login-wrap">
      <div class="login-stack">
        <header class="login-brand">
          <img
            class="login-logo"
            src="brand/hispanica-logo-blanco.svg"
            alt="Hispánica Distribuciones"
          />
          <h1 class="login-tagline">Panel de control</h1>
          <p class="login-tagline-sub">Pedidos, clientes y reparto en un solo lugar.</p>
        </header>

        <div class="login-card">
          <h2 class="login-form-title">Inicia sesión</h2>

          <form (submit)="submit($event)">
            <ui-field
              label="RUC de la empresa"
              icon="apartment"
              placeholder="11 dígitos"
              [(value)]="ruc"
              [error]="rucError()"
            />
            <ui-field label="Usuario" icon="person" [(value)]="username" [error]="userError()" />

            <ui-field
              label="Contraseña"
              icon="lock"
              [hasSuffix]="true"
              [type]="hidePass() ? 'password' : 'text'"
              [(value)]="password"
              [error]="passError()"
            >
              <button
                fieldSuffix
                type="button"
                class="login-eye-btn"
                [attr.aria-label]="hidePass() ? 'Mostrar contraseña' : 'Ocultar contraseña'"
                (click)="hidePass.set(!hidePass())"
              >
                <span class="material-icons" aria-hidden="true">{{
                  hidePass() ? 'visibility' : 'visibility_off'
                }}</span>
              </button>
            </ui-field>

            @if (error()) {
              <p class="login-error" role="alert">{{ error() }}</p>
            }

            <button
              uiButton
              variant="primary"
              type="submit"
              class="login-submit"
              [loading]="loading()"
            >
              Iniciar sesión
            </button>
          </form>
        </div>
      </div>
    </div>
  `,
  styles: [
    `
      :host {
        font-family: var(--font-sans);
      }
      .login-wrap {
        height: 100dvh;
        overflow-y: auto;
        display: grid;
        place-items: center;
        padding: var(--sp-6);
        background: var(--brand-gradient);
      }
      .login-stack {
        width: 100%;
        max-width: var(--modal-w-sm);
        display: flex;
        flex-direction: column;
        gap: var(--sp-6);
        animation: login-in var(--dur-slow) var(--ease-standard);
      }
      @keyframes login-in {
        from {
          opacity: 0;
          transform: translateY(var(--sp-2));
        }
      }

      /* — Marca sobre el degradado — */
      .login-brand {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: var(--sp-2);
        text-align: center;
      }
      .login-logo {
        display: block;
        height: var(--sp-10); /* 40 px: md 101 §3.8; ancho automático */
        width: auto;
        margin-bottom: var(--sp-2);
      }
      .login-tagline {
        margin: 0;
        font: var(--fw-h1) var(--fs-h1) / var(--lh-h1) var(--font-sans);
        color: var(--topbar-ink);
      }
      .login-tagline-sub {
        margin: 0;
        font-size: var(--fs-body);
        color: var(--topbar-ink-muted);
      }

      /* — Tarjeta del formulario — */
      .login-card {
        background: var(--surface);
        color: var(--ink);
        border: var(--border-hair);
        border-radius: var(--radius-card);
        box-shadow: var(--elev-dialog);
        padding: var(--sp-8);
      }
      .login-form-title {
        margin: 0 0 var(--sp-6);
        font: var(--fw-h1) var(--fs-h1) / var(--lh-h1) var(--font-sans);
        color: var(--ink);
      }
      form {
        display: grid;
        gap: var(--sp-4);
      }
      .login-eye-btn {
        position: absolute;
        right: var(--sp-1);
        top: 50%;
        transform: translateY(-50%);
        width: var(--control-sm);
        height: var(--control-sm);
        display: grid;
        place-items: center;
        border: 0;
        border-radius: var(--radius-sm-control);
        background: transparent;
        color: var(--ink-muted);
        cursor: pointer;
      }
      .login-eye-btn:hover {
        color: var(--ink);
      }
      .login-eye-btn .material-icons {
        font-size: var(--fs-icon);
      }
      .login-error {
        margin: 0;
        padding: var(--sp-3) var(--sp-4);
        background: var(--tone-danger-wash);
        color: var(--tone-danger);
        border-radius: var(--radius-control);
        font-size: var(--fs-meta);
        line-height: var(--lh-meta);
      }
      .login-submit {
        width: 100%;
        margin-top: var(--sp-2);
      }

      /* ui-field se rediseña en el md 102; aquí solo se le da el radio y el
         foco del sistema v2 dentro de esta tarjeta. */
      :host ::ng-deep .login-card .ui-input {
        border-radius: var(--radius-control);
      }
      :host ::ng-deep .login-card .ui-input:focus-visible {
        border-color: var(--accent);
        box-shadow: var(--halo-focus);
      }

      /* Laptop 1366×768 al 125 %: la ventana útil mide ~580 px de alto. */
      @media (max-height: 720px) {
        .login-wrap {
          padding: var(--sp-4);
        }
        .login-stack {
          gap: var(--sp-4);
        }
        .login-brand {
          gap: var(--sp-1);
        }
        .login-card {
          padding: var(--sp-6);
        }
        .login-form-title {
          margin-bottom: var(--sp-4);
        }
        form {
          gap: var(--sp-3);
        }
      }
      @media (max-width: 480px) {
        .login-wrap {
          padding: var(--sp-4);
        }
        .login-card {
          padding: var(--sp-6) var(--sp-5);
        }
      }
    `,
  ],
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  readonly ruc = signal(localStorage.getItem(RUC_KEY) ?? '');
  readonly username = signal('');
  readonly password = signal('');

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hidePass = signal(true);
  /** Los errores por campo solo aparecen después del primer intento. */
  private submitted = signal(false);

  readonly rucError = computed(() => {
    if (!this.submitted()) return '';
    if (!this.ruc().trim()) return 'Escribe el RUC de la empresa.';
    return /^\d{11}$/.test(this.ruc().trim()) ? '' : 'El RUC debe tener 11 dígitos.';
  });
  readonly userError = computed(() =>
    this.submitted() && !this.username().trim() ? 'Escribe tu usuario.' : '',
  );
  readonly passError = computed(() =>
    this.submitted() && !this.password() ? 'Escribe tu contraseña.' : '',
  );

  submit(ev: Event) {
    ev.preventDefault();
    this.submitted.set(true);
    if (this.loading() || this.rucError() || this.userError() || this.passError()) return;

    this.loading.set(true);
    this.error.set(null);
    const ruc = this.ruc().trim();
    localStorage.setItem(RUC_KEY, ruc); // el RUC es fijo por empresa: se recuerda

    this.auth.login(ruc, this.username().trim(), this.password()).subscribe({
      next: (res) => {
        this.auth.handleTokens(res);
        void this.router.navigateByUrl('/splash');
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.detail ?? 'No se pudo iniciar sesión. Verifica tus datos.');
      },
    });
  }
}
