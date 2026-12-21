import { Component, computed, inject, input, output } from '@angular/core';
import { map } from 'rxjs/operators';
import { UiField, UiFieldOption } from '../../../shared/ui/field/field';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { UiLookupItem, UiTypeahead } from '../../../shared/ui/typeahead/typeahead';
import { SalesChannelOption } from '../../../shared/utils/sales-channels';
import { LookupService, toUiLookup } from '../../promos/lookup';
import {
  MAX_RANGE_DAYS,
  PERFORMANCE_ORIGINS,
  PERFORMANCE_PERIODS,
  PerformanceFilters,
  PerformancePeriod,
  rangeChipText,
} from '../domain/salesperson-performance.format';

/** "Todos" del segmentado de canal (no se envía). */
const ALL_CHANNELS = 0;

/**
 * Tarjeta de filtros de Liquidación de vendedores (md 106 §6.2): Periodo,
 * Fecha / Rango, Canal, Origen y Vendedor, en una fila que se parte en dos
 * si no entra. Presentacional: emite el cambio y la página lo lleva a la URL.
 */
@Component({
  selector: 'app-performance-filters',
  imports: [UiField, UiSegmented, UiTypeahead],
  template: `
    <section class="pf">
      <div class="pf-f">
        <span class="pf-label" id="pf-period">Periodo</span>
        <ui-segmented
          ariaLabel="Periodo"
          [options]="periods"
          [value]="value().period"
          (valueChange)="setPeriod($event)"
        />
      </div>

      <div class="pf-f">
        @switch (value().period) {
          @case ('dia') {
            <span class="pf-label">Fecha</span>
            <ui-field
              class="pf-date"
              type="date"
              label="Fecha"
              [hideLabel]="true"
              [compact]="true"
              [max]="today()"
              [value]="value().date"
              (valueChange)="patch({ date: $event || today() })"
            />
          }
          @case ('personalizado') {
            <span class="pf-label">Desde – hasta</span>
            <div class="pf-range">
              <ui-field
                class="pf-date"
                type="date"
                label="Desde"
                [hideLabel]="true"
                [compact]="true"
                [max]="today()"
                [invalid]="!!error()"
                [value]="value().customFrom"
                (valueChange)="patch({ customFrom: $event })"
              />
              <span class="pf-to" aria-hidden="true">–</span>
              <ui-field
                class="pf-date"
                type="date"
                label="Hasta"
                [hideLabel]="true"
                [compact]="true"
                [max]="today()"
                [invalid]="!!error()"
                [value]="value().customTo"
                (valueChange)="patch({ customTo: $event })"
              />
            </div>
            <span class="pf-hint">Máximo {{ maxDays }} días</span>
          }
          @default {
            <span class="pf-label">Rango</span>
            <span class="pf-chip">
              <span class="material-icons" aria-hidden="true">date_range</span>
              <b>{{ chipText() }}</b>
            </span>
          }
        }
      </div>

      <div class="pf-f">
        <span class="pf-label">Canal</span>
        <ui-segmented
          ariaLabel="Canal"
          [options]="channelOptions()"
          [value]="value().channelId ?? all"
          (valueChange)="patch({ channelId: $event === all ? null : $event })"
        />
      </div>

      <div class="pf-f">
        <span class="pf-label">Origen</span>
        <ui-field
          class="pf-select"
          type="select"
          label="Origen"
          [hideLabel]="true"
          [compact]="true"
          [options]="origins"
          [value]="value().origin"
          (valueChange)="patch({ origin: $event })"
        />
      </div>

      <div class="pf-f pf-grow">
        <span class="pf-label">Vendedor</span>
        <ui-typeahead
          label="Vendedor"
          placeholder="Todos los vendedores"
          icon="search"
          [hideLabel]="true"
          [compact]="true"
          [clearOnPick]="false"
          [search]="searchSalespeople"
          [selected]="salesperson()"
          (selectedChange)="patch({ salespersonId: $event?.id ?? null })"
        />
      </div>
    </section>
    @if (error()) {
      <p class="pf-error" role="alert">{{ error() }}</p>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        padding: var(--sp-4) var(--sp-5);
        background: var(--surface);
        border: var(--border-hair);
        border-radius: var(--radius-card);
        box-shadow: var(--shadow-card);
      }
      .pf {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        gap: var(--sp-3) var(--sp-4);
      }
      .pf-f {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-width: 0;
      }
      .pf-grow {
        flex: 1;
        min-width: 220px;
      }
      .pf-label {
        font-size: var(--fs-label);
        font-weight: 600;
        color: var(--ink-muted);
      }
      .pf-date {
        width: 160px;
      }
      .pf-select {
        min-width: 150px;
      }
      .pf-range {
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .pf-to,
      .pf-hint {
        font-size: var(--fs-label);
        color: var(--ink-muted);
      }
      .pf-to {
        font-size: var(--fs-meta);
      }
      .pf-chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: var(--control-h);
        padding: 0 var(--sp-3);
        border-radius: var(--radius-control);
        background: var(--surface-sunk);
        font-size: var(--fs-meta);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .pf-chip .material-icons {
        font-size: 18px;
        color: var(--ink-muted);
      }
      .pf-chip b {
        font-weight: 600;
      }
      .pf-error {
        margin: var(--sp-2) 0 0;
        font-size: var(--fs-meta);
        color: var(--tone-danger);
      }
    `,
  ],
})
export class PerformanceFiltersCard {
  readonly value = input.required<PerformanceFilters>();
  /** Rango ya resuelto (chip de 7 días y Este mes). */
  readonly range = input<{ from: string; to: string } | null>(null);
  readonly channels = input<SalesChannelOption[]>([]);
  /** Vendedor elegido con su nombre (para el autocompletado). */
  readonly salesperson = input<UiLookupItem | null>(null);
  readonly today = input.required<string>();
  /** Rango inválido (§6.2) o el `detail` de un 400 (§4.3). */
  readonly error = input('');
  readonly valueChange = output<PerformanceFilters>();

  private lookup = inject(LookupService);

  protected readonly periods: UiSegmentedOption<PerformancePeriod>[] = PERFORMANCE_PERIODS;
  protected readonly origins: UiFieldOption[] = PERFORMANCE_ORIGINS;
  protected readonly maxDays = MAX_RANGE_DAYS;
  protected readonly all = ALL_CHANNELS;

  protected readonly channelOptions = computed<UiSegmentedOption<number>[]>(() => [
    { value: ALL_CHANNELS, label: 'Todos' },
    ...this.channels().map((c) => ({ value: c.id, label: c.name })),
  ]);

  protected readonly chipText = computed(() => {
    const r = this.range();
    return r ? rangeChipText(r.from, r.to) : '';
  });

  protected searchSalespeople = (q: string) =>
    this.lookup.users(q).pipe(map((items) => toUiLookup(items)));

  protected patch(p: Partial<PerformanceFilters>): void {
    this.valueChange.emit({ ...this.value(), ...p });
  }

  protected setPeriod(period: PerformancePeriod): void {
    const v = this.value();
    // Personalizado arranca con el rango que se estaba viendo.
    if (period === 'personalizado' && !v.customFrom && !v.customTo) {
      const r = this.range();
      this.patch({ period, customFrom: r?.from ?? this.today(), customTo: r?.to ?? this.today() });
      return;
    }
    this.patch({ period });
  }
}
