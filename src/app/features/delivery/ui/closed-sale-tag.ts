import { Component } from '@angular/core';
import { UiTag } from '../../../shared/ui/tag/tag';

/** Chip "Venta cerrada" de un comprobante de supervisión — md 109, sección 10. */
@Component({
  selector: 'app-closed-sale-tag',
  imports: [UiTag],
  template: `
    <ui-tag
      color="var(--tone-warn)"
      [mix]="14"
      icon="lock"
      title="Venta de supervisión: solo se entrega o se rechaza completa"
    >
      Venta cerrada
    </ui-tag>
  `,
  styles: [
    `
      :host {
        display: inline-flex;
        vertical-align: middle;
      }
    `,
  ],
})
export class ClosedSaleTag {}
