import {
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { UiAlert } from '../../shared/ui/alert/alert';
import { UiBrandLogo } from '../../shared/ui/brand-logo/brand-logo';
import { UiButton } from '../../shared/ui/button/button';
import { UiCheckbox } from '../../shared/ui/checkbox/checkbox';
import { UiField } from '../../shared/ui/field/field';
import { AuthService } from '../../core/auth/auth';
import { APP_VERSION } from '../../core/app-version';
import { whenBootSplashHides } from '../../core/layout/boot-splash';
import {
  HISPANICA_RUC,
  clearRememberedLogin,
  readRememberedLogin,
  saveRememberedLogin,
} from './domain/login-remember';
import { LoginRouteMap } from './ui/login-route-map';

const NO_CONNECTION_MESSAGE =
  'No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.';
const LOGIN_FAILED_FALLBACK = 'No se pudo iniciar sesión. Verifica tus datos.';

/**
 * Login v2 "La ruta del día" (md 102). A la derecha, el formulario con la
 * empresa ya puesta (Hispánica) y "Recordar usuario"; a la izquierda, el
 * panel de marca. No cambia lo que se envía: RUC, usuario y contraseña,
 * igual que antes, por AuthService.
 * Las imágenes usan ruta relativa a propósito: esta app también se empaqueta
 * como .exe con Electron y se carga con `file://`, donde una ruta que
 * empieza con "/" no resuelve.
 */
@Component({
  selector: 'app-login',
  imports: [UiAlert, UiBrandLogo, UiButton, UiCheckbox, UiField, LoginRouteMap],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  protected readonly hispanicaRuc = HISPANICA_RUC;
  protected readonly version = APP_VERSION;

  private readonly remembered = readRememberedLogin();

  /** true = bloque fijo de Hispánica; false = campo "RUC de la empresa". */
  readonly useHispanica = signal(!this.remembered?.ruc);
  readonly ruc = signal(this.remembered?.ruc ?? '');
  readonly username = signal(this.remembered?.username ?? '');
  readonly password = signal('');
  readonly remember = signal(true);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly hidePass = signal(true);
  /** El backend rechazó el intento: la contraseña se marca en rojo hasta que se edite. */
  readonly passwordRejected = signal(false);
  /** Los errores por campo solo aparecen después del primer intento. */
  private submitted = signal(false);

  private rucField = viewChild<UiField>('rucField');
  private userField = viewChild<UiField>('userField');
  private passField = viewChild<UiField>('passField');
  private routeMap = viewChild(LoginRouteMap);

  /** El splash de arranque ya se fue: entran el formulario y el panel de marca (§3.8). */
  protected readonly ready = signal(false);

  private readonly tenantTaxId = computed(() =>
    this.useHispanica() ? HISPANICA_RUC : this.ruc().trim(),
  );

  readonly rucError = computed(() =>
    this.submitted() && !this.useHispanica() && !/^\d{11}$/.test(this.ruc().trim())
      ? 'El RUC debe tener 11 dígitos'
      : '',
  );
  readonly userError = computed(() =>
    this.submitted() && !this.username().trim() ? 'Ingresa tu usuario' : '',
  );
  readonly passError = computed(() =>
    this.submitted() && !this.password() ? 'Ingresa tu contraseña' : '',
  );

  constructor() {
    // Con usuario recordado, el foco va directo a la contraseña.
    afterNextRender(() => {
      if (this.remembered) this.passField()?.focus();
      else this.userField()?.focus();

      const cancel = whenBootSplashHides(() => {
        this.ready.set(true);
        this.routeMap()?.restart(); // la ruta empieza su ciclo desde cero
      });
      this.destroyRef.onDestroy(cancel);
    });
  }

  protected changeCompany(): void {
    this.useHispanica.set(false);
    setTimeout(() => this.rucField()?.focus());
  }

  protected useHispanicaAgain(): void {
    this.useHispanica.set(true);
  }

  protected onPasswordChange(value: string): void {
    this.password.set(value);
    this.passwordRejected.set(false);
  }

  submit(ev: Event) {
    ev.preventDefault();
    this.submitted.set(true);
    if (this.loading() || this.rucError() || this.userError() || this.passError()) return;

    this.loading.set(true);
    this.error.set(null);
    this.passwordRejected.set(false);
    const ruc = this.tenantTaxId();
    const username = this.username().trim();

    this.auth.login(ruc, username, this.password()).subscribe({
      next: (res) => {
        if (this.remember()) saveRememberedLogin(username, ruc);
        else clearRememberedLogin();
        this.auth.handleTokens(res);
        void this.router.navigateByUrl('/splash');
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(
          err.status === 0 ? NO_CONNECTION_MESSAGE : (err.error?.detail ?? LOGIN_FAILED_FALLBACK),
        );
        this.passwordRejected.set(true);
        setTimeout(() => this.passField()?.focus());
      },
    });
  }
}
