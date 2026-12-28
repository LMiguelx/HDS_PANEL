import {
  Component,
  ElementRef,
  Signal,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, switchMap, timer } from 'rxjs';
import { BrandView, CustomerTypeView } from '../../../shared/models/catalog.models';
import {
  AdjustmentRuleType,
  AdjustmentScope,
  DiscountMode,
  PriceMode,
} from '../../../shared/models/order-adjustment.models';
import {
  OrderSimulationView,
  SimulateOrderCommand,
} from '../../../shared/models/promo-simulation.models';
import { UiAlert } from '../../../shared/ui/alert/alert';
import { UiButton } from '../../../shared/ui/button/button';
import { UI_DIALOG_DATA, UiDialogRef, UiDialogService } from '../../../shared/ui/dialog/dialog';
import { UiField, UiFieldOption } from '../../../shared/ui/field/field';
import { UiModal } from '../../../shared/ui/modal/modal';
import { UiOptionCard } from '../../../shared/ui/option-card/option-card';
import { UiSegmented, UiSegmentedOption } from '../../../shared/ui/segmented/segmented';
import { CatalogLookupService } from '../../catalog/catalog-lookup';
import { OrderSimulationService } from '../../promos/order-simulation';
import { OrderAdminService } from '../order-admin';
import { isOrderChangedError } from '../order-format';
import { AdjustmentPreview, AdjustmentPreviewState } from './adjustment-preview';
import { AdjustmentBaseline, previewRows } from './adjustment-preview-rows';
import {
  AdjustmentDraft,
  AdjustmentRule,
  MAX_REASON,
  RULE_ICON,
  SoldProduct,
  applyRule,
  draftFromRule,
  draftProblem,
  effectText,
  emptyDraft,
  quantityLabel,
  replacedRule,
  ruleFromDraft,
  scopeText,
  toCommand,
} from './adjustment-rules';
import { BonusProductSearch } from './bonus-product-search';

export interface AdjustmentEditorData {
  /** `detail` agrega la nota de la lista de precios de hoy (md 109 §6.3). */
  context: 'new' | 'detail';
  customerName: string;
  customerTypeId: number | null;
  customerTypeName: string | null;
  /** El pedido tal como se simula, sin ajustes. */
  order: Omit<SimulateOrderCommand, 'adjustments'>;
  products: Signal<SoldProduct[]>;
  rules: readonly AdjustmentRule[];
  editing?: AdjustmentRule;
  /** Lo que viene elegido al abrir (p. ej. ajustar una línea). */
  preset?: Partial<AdjustmentDraft>;
  /** Lo que la pantalla ya muestra; `null` mientras no haya cálculo. */
  baseline: Signal<AdjustmentBaseline | null>;
  /** Detalle: guarda la lista antes de cerrar; si falla, el modal sigue abierto (md 109 §8.4). */
  save?: (rules: AdjustmentRule[]) => Observable<unknown>;
  /** Detalle: vuelve a pedir el pedido cuando otra persona lo cambió. */
  reload?: () => void;
}

interface PreviewResult {
  key: string;
  sim: OrderSimulationView | null;
  error: string;
}

const PREVIEW_DEBOUNCE_MS = 400;

/**
 * Modal "Nuevo ajuste" / "Editar ajuste" (md 109, sección 6). Arma una regla,
 * la prueba en el backend con el resto de la lista y, al guardar, cierra con
 * la lista completa como queda: la regla reemplaza a la del mismo lugar.
 */
@Component({
  selector: 'app-adjustment-editor-dialog',
  imports: [
    AdjustmentPreview,
    BonusProductSearch,
    UiAlert,
    UiButton,
    UiField,
    UiModal,
    UiOptionCard,
    UiSegmented,
  ],
  templateUrl: './adjustment-editor-dialog.html',
  styleUrl: './adjustment-editor-dialog.scss',
})
export class AdjustmentEditorDialog {
  protected readonly ref = inject(UiDialogRef<AdjustmentRule[]>);
  protected readonly data = inject<AdjustmentEditorData>(UI_DIALOG_DATA);
  private readonly dialog = inject(UiDialogService);
  private readonly simulationSvc = inject(OrderSimulationService);
  private readonly catalogSvc = inject(CatalogLookupService);
  private readonly orderSvc = inject(OrderAdminService);

  private readonly editing = this.data.editing ?? null;
  protected readonly isEditing = !!this.editing;
  protected readonly maxReason = MAX_REASON;

  protected readonly types: {
    value: AdjustmentRuleType;
    label: string;
    help: string;
    icon: string;
  }[] = [
    { value: 'PRICE', label: 'Precio', help: 'Otra lista, manual o %', icon: RULE_ICON.PRICE },
    { value: 'DISCOUNT', label: 'Descuento', help: '% o monto en S/', icon: RULE_ICON.DISCOUNT },
    {
      value: 'BONUS',
      label: 'Bonificación',
      help: 'Producto gratis sin promoción',
      icon: RULE_ICON.BONUS,
    },
  ];
  protected readonly scopes: UiSegmentedOption<AdjustmentScope>[] = [
    { value: 'ORDER', label: 'Todo el pedido' },
    { value: 'BRAND', label: 'Una marca' },
    { value: 'LINE', label: 'Un producto' },
  ];
  protected readonly discountModes: UiSegmentedOption<DiscountMode>[] = [
    { value: 'PERCENT', label: '%' },
    { value: 'AMOUNT', label: 'S/' },
  ];

  private readonly initialDraft = this.editing
    ? draftFromRule(this.editing)
    : emptyDraft(this.data.preset);
  private readonly draftSig = signal<AdjustmentDraft>(this.initialDraft);

  // — Catálogos —
  private readonly customerTypes = signal<CustomerTypeView[]>([]);
  protected readonly customerTypesFailed = signal(false);
  private readonly allBrands = signal<BrandView[]>([]);

  protected readonly customerTypeOptions = computed<UiFieldOption[]>(() =>
    this.customerTypes().map((t) => ({ value: String(t.customerTypeId), label: t.name })),
  );
  /** Las marcas de los productos vendidos; si no se pudieron resolver, todo el catálogo. */
  private readonly brands = computed(() => {
    const found = new Map<number, string>();
    if (this.editing?.brandId != null) {
      found.set(this.editing.brandId, this.editing.brandName ?? '');
    }
    for (const p of this.data.products()) {
      if (p.brandId != null) found.set(p.brandId, p.brandName ?? '');
    }
    return found.size > 0 ? found : new Map(this.allBrands().map((b) => [b.brandId, b.name]));
  });
  protected readonly brandOptions = computed<UiFieldOption[]>(() =>
    [...this.brands()].map(([id, name]) => ({ value: String(id), label: name })),
  );

  /** El borrador con los valores por defecto de los selects ya resueltos. */
  protected readonly draft = computed<AdjustmentDraft>(() => {
    const draft = this.draftSig();
    const types = this.customerTypes();
    const otherType =
      types.find((t) => t.customerTypeId !== this.data.customerTypeId) ?? types[0] ?? null;
    return {
      ...draft,
      brandId: draft.brandId ?? this.brands().keys().next().value ?? null,
      customerTypeId: draft.customerTypeId ?? otherType?.customerTypeId ?? null,
    };
  });

  protected readonly problem = computed(() =>
    draftProblem(
      this.draft(),
      this.data.products().map((p) => p.productId),
    ),
  );
  private readonly rule = computed(() => {
    const draft = this.draft();
    return ruleFromDraft(draft, {
      products: this.data.products(),
      brandName: draft.brandId == null ? null : (this.brands().get(draft.brandId) ?? null),
      customerTypeName:
        this.customerTypes().find((t) => t.customerTypeId === draft.customerTypeId)?.name ??
        this.editing?.customerTypeName ??
        null,
    });
  });
  private readonly nextRules = computed(() =>
    applyRule(this.data.rules, this.rule(), this.editing),
  );

  protected readonly discountHelp = computed(() => {
    const draft = this.draft();
    return draft.discountMode === 'AMOUNT' && draft.scope !== 'LINE'
      ? 'El monto se reparte entre las líneas según su subtotal.'
      : 'Se aplica sobre el subtotal de cada línea, aparte del descuento de promociones.';
  });
  protected readonly bonusMeta = computed(() => {
    const bonus = this.draft().bonus;
    if (!bonus) return '';
    const stock =
      bonus.stock == null
        ? ''
        : bonus.stock > 0
          ? `stock ${quantityLabel(bonus.stock)}`
          : 'sin stock: quedará pendiente';
    return [bonus.code, bonus.brandName, stock].filter(Boolean).join(' · ');
  });

  // — Vista previa (md 109 §6.3) —
  /** Las reglas a simular, sin el motivo: escribirlo no cambia el cálculo. */
  private readonly previewKey = computed(() =>
    this.problem()
      ? null
      : JSON.stringify(this.nextRules().map((r) => ({ ...toCommand(r), reason: null }))),
  );
  private readonly previewResult = signal<PreviewResult | null>(null);

  protected readonly preview = computed<AdjustmentPreviewState>(() => {
    const problem = this.problem();
    if (problem) return { status: 'invalid', message: problem };
    const result = this.previewResult();
    if (!result || result.key !== this.previewKey()) return { status: 'loading' };
    if (!result.sim) return { status: 'error', message: result.error };
    const baseline = this.data.baseline();
    return {
      status: 'ready',
      before: baseline?.netAmount ?? null,
      after: result.sim.netAmount,
      rows: previewRows(this.rule(), this.nextRules(), result.sim, baseline, this.data.products()),
    };
  });
  protected readonly replaces = computed(() => {
    if (this.problem()) return '';
    const replaced = replacedRule(this.data.rules, this.rule(), this.editing);
    return replaced ? `${effectText(replaced)} · ${scopeText(replaced)}` : '';
  });
  protected readonly brandScope = computed(
    () => this.draft().type !== 'BONUS' && this.draft().scope === 'BRAND',
  );

  // — Guardado en el detalle (md 109 §8.4) —
  protected readonly saving = signal(false);
  protected readonly saveError = signal<{ message: string; stale: boolean } | null>(null);
  private readonly saveAlert = viewChild('saveAlert', { read: ElementRef<HTMLElement> });

  constructor() {
    this.ref.setCloseGuard(() => this.confirmClose());
    effect(() => this.saveAlert()?.nativeElement.scrollIntoView({ block: 'nearest' }));

    this.catalogSvc.customerTypes().subscribe({
      next: (list) => this.customerTypes.set(list),
      error: () => {
        this.customerTypesFailed.set(true);
        if (!this.isEditing && this.draftSig().priceMode === 'CUSTOMER_TYPE') {
          this.patch({ priceMode: 'MANUAL' });
        }
      },
    });
    if (!this.data.products().some((p) => p.brandId != null)) {
      this.catalogSvc.brands().subscribe({
        next: (list) => this.allBrands.set(list),
        error: () => this.allBrands.set([]),
      });
    }
    this.loadEditingStock();

    toObservable(this.previewKey)
      .pipe(
        switchMap((key) =>
          key == null || key === this.previewResult()?.key
            ? of(null)
            : timer(PREVIEW_DEBOUNCE_MS).pipe(switchMap(() => this.simulate(key))),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result) this.previewResult.set(result);
      });
  }

  private simulate(key: string): Observable<PreviewResult> {
    const adjustments = this.nextRules().map(toCommand);
    return this.simulationSvc.simulateOrder({ ...this.data.order, adjustments }, true).pipe(
      map((sim) => ({ key, sim, error: '' })),
      catchError((err: HttpErrorResponse) =>
        of({
          key,
          sim: null,
          error: err.error?.detail || 'No se pudo calcular la vista previa.',
        }),
      ),
    );
  }

  /** Una regla guardada no trae el stock del código: se completa para la ficha. */
  private loadEditingStock(): void {
    const bonus = this.initialDraft.bonus;
    if (!bonus?.code) return;
    this.orderSvc.bonusProducts(bonus.code).subscribe({
      next: (options) => {
        const option = options.find((o) => o.productId === bonus.productId);
        if (option && this.draftSig().bonus?.productId === option.productId) {
          this.patch({ bonus: option });
        }
      },
      error: () => undefined, // la ficha queda sin stock
    });
  }

  // ---- Edición ----

  protected patch(change: Partial<AdjustmentDraft>): void {
    this.draftSig.update((d) => ({ ...d, ...change }));
    this.saveError.set(null);
  }

  protected setType(type: AdjustmentRuleType): void {
    if (type !== this.draftSig().type) this.patch({ type, value: '' });
  }

  /** Cambiar de fila limpia el valor. */
  protected setPriceMode(priceMode: PriceMode): void {
    if (priceMode === this.draftSig().priceMode) return;
    if (priceMode === 'CUSTOMER_TYPE' && this.customerTypesFailed()) return;
    this.patch({ priceMode, value: '' });
  }

  // ---- Guardar y cerrar ----

  protected save(): void {
    if (this.problem() || this.saving()) return;
    const rules = this.nextRules();
    if (!this.data.save) {
      this.finish(rules);
      return;
    }
    this.saving.set(true);
    this.saveError.set(null);
    this.data.save(rules).subscribe({
      next: () => this.finish(rules),
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.saveError.set({
          message: err.error?.detail || 'No pudimos guardar el ajuste.',
          stale: isOrderChangedError(err),
        });
      },
    });
  }

  protected reload(): void {
    this.finish();
    this.data.reload?.();
  }

  private finish(rules?: AdjustmentRule[]): void {
    this.ref.setCloseGuard(null);
    this.ref.close(rules);
  }

  private confirmClose(): Observable<boolean> | boolean {
    if (this.saving()) return false;
    if (!this.dirty()) return true;
    return this.dialog.confirm({
      title: '¿Cerrar sin guardar?',
      message: 'Se perderá el ajuste que estabas armando.',
      confirmLabel: 'Cerrar',
      cancelLabel: 'Seguir',
    });
  }

  private dirty(): boolean {
    const comparable = ({ bonus, ...rest }: AdjustmentDraft) =>
      JSON.stringify({ ...rest, bonus: bonus?.productId ?? null });
    return comparable(this.draftSig()) !== comparable(this.initialDraft);
  }
}

/** Abre el modal; emite la lista completa como queda, o `undefined` si se cerró sin guardar. */
export function openAdjustmentEditor(
  dialog: UiDialogService,
  data: AdjustmentEditorData,
): Observable<AdjustmentRule[] | undefined> {
  return dialog
    .open<AdjustmentEditorDialog, AdjustmentEditorData, AdjustmentRule[]>(AdjustmentEditorDialog, {
      width: '720px',
      data,
    })
    .afterClosed();
}
