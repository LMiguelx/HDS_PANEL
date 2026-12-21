import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { PageResponse } from '../../shared/models/api.models';
import {
  AddMembersResult,
  CreateFromFileResult,
  CreateSegmentCommand,
  ImportMode,
  ImportResult,
  MemberView,
  SegmentHistory,
  SegmentPromo,
  SegmentView,
} from './segment.models';

/**
 * CustomerSegmentController, /api/segments — md 108 §4.1. `segment.manage`.
 * Multipart con `FormData` sin fijar `Content-Type` (el navegador arma el boundary).
 */
@Injectable({ providedIn: 'root' })
export class SegmentAdminService {
  private http = inject(HttpClient);
  private base = `${environment.apiUrl}/segments`;

  /** El listado se pide siempre con archivados y se filtra en el panel (§5.1). */
  list(includeArchived = true) {
    const params = new HttpParams().set('includeArchived', String(includeArchived));
    return this.http.get<SegmentView[]>(this.base, { params });
  }

  detail(segmentId: number) {
    return this.http.get<SegmentView>(`${this.base}/${segmentId}`);
  }

  create(cmd: CreateSegmentCommand) {
    return this.http.post<SegmentView>(this.base, cmd);
  }

  /** Revisa un CSV para un segmento nuevo, sin guardar. */
  previewFile(file: File) {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<ImportResult>(`${this.base}/preview-file`, form);
  }

  /** Crea el segmento y carga el CSV en una sola operación. */
  createFromFile(name: string, file: File) {
    const form = new FormData();
    form.append('name', name);
    form.append('file', file, file.name);
    return this.http.post<CreateFromFileResult>(`${this.base}/from-file`, form);
  }

  rename(segmentId: number, name: string) {
    return this.http.patch<SegmentView>(`${this.base}/${segmentId}`, { name });
  }

  /** Solo si `deletable`; si se usa en promociones responde 409. */
  remove(segmentId: number) {
    return this.http.delete<void>(`${this.base}/${segmentId}`);
  }

  archive(segmentId: number) {
    return this.http.post<void>(`${this.base}/${segmentId}/archive`, {});
  }

  activate(segmentId: number) {
    return this.http.post<void>(`${this.base}/${segmentId}/activate`, {});
  }

  members(segmentId: number, q: string, page = 0, size = 50, inactiveOnly = false) {
    let params = new HttpParams().set('page', page).set('size', size);
    if (q) params = params.set('q', q);
    if (inactiveOnly) params = params.set('inactiveOnly', true);
    return this.http.get<PageResponse<MemberView>>(`${this.base}/${segmentId}/members`, {
      params,
    });
  }

  /** CSV de todos los clientes; el nombre viene en `Content-Disposition`. */
  exportMembers(segmentId: number) {
    return this.http.get(`${this.base}/${segmentId}/members/export`, {
      responseType: 'blob',
      observe: 'response',
    });
  }

  /** Varios a mano (hasta 500). */
  addMembers(segmentId: number, customerIds: number[]) {
    return this.http.post<AddMembersResult>(`${this.base}/${segmentId}/members`, {
      customerIds,
    });
  }

  addMember(segmentId: number, customerId: number) {
    return this.http.post<void>(`${this.base}/${segmentId}/members/${customerId}`, {});
  }

  removeMember(segmentId: number, customerId: number) {
    return this.http.delete<void>(`${this.base}/${segmentId}/members/${customerId}`);
  }

  /** dryRun=true solo revisa; dryRun=false aplica (hay que mandarlo explícito). */
  importMembers(segmentId: number, file: File, mode: ImportMode, dryRun: boolean) {
    const form = new FormData();
    form.append('file', file, file.name);
    const params = new HttpParams().set('mode', mode).set('dryRun', String(dryRun));
    return this.http.post<ImportResult>(`${this.base}/${segmentId}/members/import`, form, {
      params,
    });
  }

  promos(segmentId: number) {
    return this.http.get<SegmentPromo[]>(`${this.base}/${segmentId}/promos`);
  }

  history(segmentId: number) {
    return this.http.get<SegmentHistory[]>(`${this.base}/${segmentId}/history`);
  }
}
