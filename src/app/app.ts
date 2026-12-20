import { Component, inject, signal } from '@angular/core';
import {
  NavigationCancel,
  NavigationEnd,
  NavigationError,
  Router,
  RouterOutlet,
} from '@angular/router';
import { filter, take } from 'rxjs';
import { hideBootSplash } from './core/layout/boot-splash';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('hdsapp-frontend');

  constructor() {
    // La primera navegación terminó (login o Inicio, según la sesión): el
    // splash de index.html ya puede irse. El splash no decide a dónde se va.
    inject(Router)
      .events.pipe(
        filter(
          (e) =>
            e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError,
        ),
        take(1),
      )
      .subscribe(() => hideBootSplash());
  }
}
