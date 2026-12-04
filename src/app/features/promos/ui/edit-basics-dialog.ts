import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { UiButton } from '../../../shared/ui/button/button';
import { UiField } from '../../../shared/ui/field/field';
import { UiCheckbox } from '../../../shared/ui/checkbox/checkbox';
import { UiToggle } from '../../../shared/ui/toggle/toggle';
import { UiModal } from '../../../shared/ui/modal/modal';
import { UI_DIALOG_DATA, UiDialogRef, UiDialogService } from '../../../shared/ui/dialog/dialog';
import { ToastService } from '../../../core/ui/toast';
import { PromoService } from '../promo';
import { LookupService } from '../lookup';
import { PromoDetail } from '../promo.types';
import { dateText, joinWithY, PRIORITY_OPTIONS } from '../promo-format';

/** `'duplicate'`: el usuario pulsó Duplicar — el detalle hace la navegación real. */
export type EditBasicsDialogResult = PromoDetail | 'duplicate';

interface ChannelOption {
  value: string;
  label: string;
}

/**
 * Edición básica — doc 44, sección 7.3: PATCH /promos/{id}/basics. Única
 * vía de edición cuando `definitionEditable = false` (ya se aplicó en
 * pedidos): nombre, fecha de fin, prioridad, destacada y — doc 100,
 * parte 1 — agregar canales (nunca quitar los que ya tiene).
 */
@Component({
  selector: 'app-edit-basics-dialog',
  imports: [UiButton, UiField, UiCheckbox, UiToggle, UiModal],
  template: `
    <ui-modal [title]="'Editar promoción · ' + promo.code" (close)="closeAttempt()">
      <div class="ebd">
        <div class="ebd-banner">
          <div class="ebd-banner-row">
            <span class="material-icons" aria-hidden="true">info</span>
            <p class="ebd-banner-text">
              {{
                promo.editBlockReason ||
                  'Ya se aplicó en pedidos: solo puedes cambiar el nombre, la fecha de fin, la prioridad, si es destacada y agregar canales. Para cambiar la regla, duplícala o crea una nueva.'
              }}
            </p>
          </div>
          <div class="ebd-banner-actions">
            <button uiButton variant="secondary" size="sm" (click)="duplicate()">Duplicar</button>
          </div>
        </div>

        <ui-field label="Nombre" [(value)]="name" [error]="nameError()" />

        <div class="ebd-vigencia">
          <div class="ebd-from">
            <span class="ebd-from-label">Desde</span>
            <span class="ebd-from-value">
              {{ startDateText }}
              <span class="material-icons" aria-hidden="true">lock</span>
            </span>
            <span class="ebd-from-hint">no se puede cambiar</span>
          </div>
          <ui-field
            label="Hasta"
            type="date"
            [(value)]="endDate"
            [disabled]="noEndDate()"
            [error]="endDateError()"
          />
        </div>
        <ui-checkbox label="Sin fecha de fin" [(checked)]="noEndDate" />

        <div class="ebd-channels">
          <span class="ebd-channels-label">Canales</span>
          @if (allChannelsLocked) {
            <div class="ebd-chips-row">
              <button type="button" class="ebd-chip on locked" disabled>
                <span class="material-icons" aria-hidden="true">lock</span>
                Todos los canales
              </button>
            </div>
            <p class="ebd-channels-hint">Ya llega a todos los canales.</p>
          } @else {
            <div class="ebd-chips-row">
              @for (opt of channelOptions(); track opt.value) {
                @if (isLocked(opt.value)) {
                  <button
                    type="button"
                    class="ebd-chip on locked"
                    disabled
                    title="Ya se aplicó en pedidos de este canal"
                  >
                    <span class="material-icons" aria-hidden="true">lock</span>
                    {{ opt.label }}
                  </button>
                } @else {
                  <button
                    type="button"
                    class="ebd-chip"
                    [class.on]="isAdded(opt.value)"
                    (click)="toggleChannel(opt.value)"
                  >
                    @if (isAdded(opt.value)) {
                      <span class="material-icons" aria-hidden="true">check</span>
                    }
                    {{ opt.label }}
                  </button>
                }
              }
            </div>
            @if (willBecomeAllChannels()) {
              <p class="ebd-channels-hint">
                Quedará para todos los canales, también los que se creen en el futuro.
              </p>
            } @else {
              <p class="ebd-channels-hint">
                Puedes agregar canales; los que ya tiene no se pueden quitar.
              </p>
            }
          }
        </div>

        <ui-field
          label="Prioridad"
          type="select"
          [(value)]="priority"
          [options]="priorityOptions"
        />

        <ui-toggle
          label="Destacada en la app"
          [(checked)]="featured"
          hint="El vendedor la ve entre las primeras. No cambia cómo se aplica la promoción."
        />

        @if (error()) {
          <div class="ebd-error">
            <p>{{ error() }}</p>
            @if (showActivePromosLink()) {
              <button type="button" class="ebd-error-link" (click)="viewActivePromos()">
                Ver promociones vigentes
              </button>
            }
          </div>
        }
      </div>

      <ng-container modalFooter>
        <button uiButton variant="secondary" (click)="closeAttempt()">Cancelar</button>
        <button
          uiButton
          variant="primary"
          [loading]="saving()"
          [disabled]="!canSave()"
          (click)="submit()"
        >
          Guardar cambios
        </button>
      </ng-container>
    </ui-modal>
  `,
  styles: [
    `
      .ebd {
        display: grid;
        gap: 16px;
      }
      .ebd-banner {
        display: grid;
        gap: 10px;
        padding: 12px 14px;
        background: var(--faint);
        border: 1px solid var(--hairline);
      }
      .ebd-banner-row {
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .ebd-banner-text {
        margin: 0;
        font-size: 13px;
        color: var(--ink-muted);
      }
      .ebd-banner .material-icons {
        flex: none;
        font-size: 18px;
        color: var(--ink-muted);
      }
      .ebd-banner-actions {
        display: flex;
        justify-content: flex-end;
      }
      .ebd-vigencia {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 14px;
      }
      .ebd-from {
        display: grid;
        gap: 6px;
      }
      .ebd-from-label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
      }
      .ebd-from-value {
        min-height: var(--touch-min);
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 15px;
        color: var(--ink);
        box-sizing: border-box;
      }
      .ebd-from-value .material-icons {
        font-size: 16px;
        color: var(--ink-muted);
      }
      .ebd-from-hint {
        font-size: 12px;
        color: var(--ink-muted);
      }
      .ebd-channels {
        display: grid;
        gap: 6px;
      }
      .ebd-channels-label {
        font-size: 13px;
        font-weight: 600;
        color: var(--ink);
      }
      .ebd-chips-row {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .ebd-chip {
        appearance: none;
        cursor: pointer;
        border: 2px solid var(--divider);
        background: var(--surface);
        color: var(--ink-muted);
        font-weight: 700;
        font-size: 13px;
        padding: 7px 14px;
        border-radius: var(--radius-pill);
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .ebd-chip .material-icons {
        font-size: 16px;
      }
      .ebd-chip.on {
        border-color: var(--accent);
        background: var(--accent);
        color: var(--on-accent);
      }
      .ebd-chip.locked {
        cursor: not-allowed;
        opacity: 0.85;
      }
      .ebd-channels-hint {
        margin: 0;
        font-size: 12px;
        color: var(--ink-muted);
      }
      .ebd-error {
        display: grid;
        gap: 4px;
      }
      .ebd-error p {
        margin: 0;
        color: var(--accent-ink);
        font-size: 13px;
      }
      .ebd-error-link {
        justify-self: start;
        appearance: none;
        background: none;
        border: 0;
        padding: 0;
        cursor: pointer;
        font-family: var(--font-sans);
        font-size: 13px;
        font-weight: 700;
        text-decoration: underline;
        color: var(--accent-ink);
      }

      @media (max-width: 500px) {
        .ebd-vigencia {
          grid-template-columns: 1fr;
        }
      }
    `,
  ],
})
export class EditBasicsDialog {
  protected ref = inject(UiDialogRef<EditBasicsDialogResult>);
  protected promo = inject<PromoDetail>(UI_DIALOG_DATA);
  private promoSvc = inject(PromoService);
  private lookupSvc = inject(LookupService);
  private dialog = inject(UiDialogService);
  private toast = inject(ToastService);
  private router = inject(Router);

  protected priorityOptions = PRIORITY_OPTIONS;
  protected startDateText = dateText(this.promo.startDate ?? undefined) || 'Sin fecha de inicio';

  protected name = signal(this.promo.name ?? '');
  protected endDate = signal(this.promo.endDate ?? '');
  protected noEndDate = signal(!this.promo.endDate);
  protected priority = signal(this.promo.priority ? String(this.promo.priority) : '100');
  protected featured = signal(this.promo.featured ?? false);
  protected saving = signal(false);
  protected error = signal('');

  // Canales — doc 100, parte 1: los actuales nunca se quitan, solo se agregan.
  protected allChannelsLocked = (this.promo.salesChannelIds ?? []).length === 0;
  private lockedChannelIds = this.promo.salesChannelIds ?? [];
  protected channelOptions = signal<ChannelOption[]>([]);
  protected addedChannelIds = signal<number[]>([]);

  protected nameError = computed(() => (this.name().trim() ? '' : 'Escribe un nombre.'));
  protected endDateError = computed(() => {
    if (this.noEndDate() || !this.endDate() || !this.promo.startDate) return '';
    return this.endDate() < this.promo.startDate ? 'No puede ser anterior a "Desde".' : '';
  });

  protected willBecomeAllChannels = computed(() => {
    const total = this.channelOptions().length;
    return total > 0 && this.lockedChannelIds.length + this.addedChannelIds().length === total;
  });

  private hasChanges = computed(() => {
    const originalEndDate = this.promo.endDate ?? '';
    const newEndDate = this.noEndDate() ? '' : this.endDate();
    return (
      this.name().trim() !== (this.promo.name ?? '').trim() ||
      newEndDate !== originalEndDate ||
      Number(this.priority()) !== this.promo.priority ||
      this.featured() !== (this.promo.featured ?? false) ||
      this.addedChannelIds().length > 0
    );
  });

  protected canSave = computed(
    () => !this.saving() && !this.nameError() && !this.endDateError() && this.hasChanges(),
  );

  protected showActivePromosLink = computed(() => /promoci[oó]n vigente/i.test(this.error()));

  constructor() {
    this.lookupSvc.salesChannels().subscribe((items) => {
      this.channelOptions.set(
        items.filter((i) => i.id !== 0).map((i) => ({ value: String(i.id!), label: i.name ?? '' })),
      );
    });

    // Backdrop/Esc pasan por la misma compuerta que Cancelar/X — doc 100, parte 2.2.
    this.ref.setCloseGuard(() => {
      if (!this.hasChanges()) return true;
      return this.dialog.confirm({
        title: 'Cerrar sin guardar',
        message: 'Hay cambios sin guardar. ¿Deseas cerrar sin guardarlos?',
        confirmLabel: 'Cerrar sin guardar',
        destructive: true,
      });
    });
  }

  protected isLocked(value: string): boolean {
    return this.lockedChannelIds.includes(Number(value));
  }

  protected isAdded(value: string): boolean {
    return this.addedChannelIds().includes(Number(value));
  }

  protected toggleChannel(value: string) {
    const id = Number(value);
    if (this.lockedChannelIds.includes(id)) return; // nunca se quita un canal ya aplicado
    this.addedChannelIds.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
  }

  private finalChannelIds(): number[] {
    return [...this.lockedChannelIds, ...this.addedChannelIds()];
  }

  private addedChannelNames(): string[] {
    const ids = this.addedChannelIds();
    return this.channelOptions()
      .filter((o) => ids.includes(Number(o.value)))
      .map((o) => o.label);
  }

  /** Busca a qué canal agregado se refiere el choque — si no coincide, usa el primero. */
  private conflictChannelId(): number | null {
    const added = this.addedChannelIds();
    if (added.length === 0) return null;
    const msg = this.error().toLowerCase();
    const match = this.channelOptions().find(
      (o) => added.includes(Number(o.value)) && msg.includes(o.label.toLowerCase()),
    );
    return match ? Number(match.value) : added[0];
  }

  protected viewActivePromos() {
    const channelId = this.conflictChannelId();
    this.ref.close();
    this.router.navigate(['/promociones'], {
      queryParams: channelId ? { channelId } : {},
    });
  }

  protected duplicate() {
    this.ref.close('duplicate');
  }

  /** Cierre vía botón Cancelar / X — misma compuerta que backdrop/Esc (ver constructor). */
  protected closeAttempt() {
    this.ref.requestClose();
  }

  protected submit() {
    if (!this.canSave()) return;
    this.saving.set(true);
    this.error.set('');
    const addedIds = this.addedChannelIds();
    this.promoSvc
      .updateBasics(this.promo.promoId!, {
        name: this.name().trim(),
        endDate: this.noEndDate() ? null : this.endDate() || null,
        priority: Number(this.priority()),
        featured: this.featured(),
        ...(addedIds.length > 0 ? { salesChannelIds: this.finalChannelIds() } : {}),
      })
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          if (addedIds.length > 0) {
            this.toast.success(
              updated.salesChannelIds.length === 0
                ? 'Ahora llega a todos los canales.'
                : `Ahora también llega a ${joinWithY(this.addedChannelNames())}.`,
            );
          }
          this.ref.close(updated);
        },
        error: (err) => {
          this.saving.set(false);
          const detalle = err?.error?.detail ?? err?.error?.message;
          this.error.set(detalle || 'No pudimos guardar los cambios.');
        },
      });
  }
}
