import { describe, expect, it } from 'vitest';
import { ImportResult } from '../segment.models';
import {
  EXCEL_FILE_TEXT,
  FILE_TOO_BIG_TEXT,
  addedManualToast,
  codesCsv,
  createdManualToast,
  hasChanges,
  importedToast,
  manualPrimaryLabel,
  noChangesText,
  resultTiles,
  reviewPrimaryLabel,
  segmentFileError,
  templateCsv,
  uploadErrorText,
} from './segment-upload';

const result = (o: Partial<ImportResult> = {}): ImportResult => ({
  totalRows: 5321,
  invalidRows: 0,
  duplicatesInFile: 5,
  matched: 5278,
  inactive: 12,
  notFound: 38,
  alreadyMembers: 0,
  toAdd: 5266,
  toRemove: 0,
  applied: false,
  notFoundSample: [],
  invalidSample: [],
  paddedCodes: 1904,
  fileName: 'rinti.csv',
  ...o,
});

describe('segment-upload', () => {
  it('valida el archivo en el navegador', () => {
    expect(segmentFileError({ name: 'a.xlsx', size: 10 })).toBe(EXCEL_FILE_TEXT);
    expect(segmentFileError({ name: 'a.XLS', size: 10 })).toBe(EXCEL_FILE_TEXT);
    expect(segmentFileError({ name: 'a.pdf', size: 10 })).toBe('El archivo debe ser .csv o .txt.');
    expect(segmentFileError({ name: 'a.csv', size: 6 * 1024 * 1024 })).toBe(FILE_TOO_BIG_TEXT);
    expect(segmentFileError({ name: 'a.txt', size: 10 })).toBeNull();
  });

  it('tarjetas según el flujo', () => {
    const labels = (t: { label: string }[]) => t.map((x) => x.label);
    expect(labels(resultTiles(result(), { existing: false, importMode: 'ADD' }))).toEqual([
      'Se agregan',
      'Dados de baja',
      'No encontrados',
      'Repetidos',
    ]);
    const replace = resultTiles(result({ invalidRows: 2, duplicatesInFile: 0 }), {
      existing: true,
      importMode: 'REPLACE',
    });
    expect(labels(replace)).toEqual([
      'Se agregan',
      'Ya estaban',
      'Se quitan',
      'Dados de baja',
      'No encontrados',
      'Inválidos',
    ]);
    expect(
      resultTiles(result({ notFound: 0 }), { existing: false, importMode: 'ADD' })[2].tone,
    ).toBe('neutral');
  });

  it('botones y sin cambios', () => {
    expect(reviewPrimaryLabel(result(), 'new', 'ADD')).toBe('Crear segmento con 5,266 clientes');
    expect(reviewPrimaryLabel(result(), 'existing', 'ADD')).toBe('Agregar 5,266 clientes');
    expect(reviewPrimaryLabel(result({ toRemove: 3 }), 'existing', 'REPLACE')).toBe(
      'Reemplazar: +5,266 / −3',
    );
    expect(hasChanges(result({ toAdd: 0 }))).toBe(false);
    expect(noChangesText('wizard')).toContain('El archivo no tiene clientes activos.');
    expect(manualPrimaryLabel(2, 'new')).toBe('Crear segmento (2 clientes)');
    expect(manualPrimaryLabel(2, 'existing')).toBe('Agregar 2 clientes');
  });

  it('toasts', () => {
    expect(createdManualToast('X', 2, 3)).toBe(
      'Segmento «X» creado con 2 clientes. Los dados de baja no se agregaron.',
    );
    expect(importedToast(result({ toRemove: 4 }), 'REPLACE')).toBe(
      'Segmento actualizado: +5,266 / −4.',
    );
    expect(
      addedManualToast({ requested: 4, added: 2, alreadyMembers: 1, inactive: 1, notFound: 0 }),
    ).toBe('Se agregaron 2 clientes. 1 ya estaban. 1 dados de baja no se agregaron.');
  });

  it('archivos y errores', () => {
    expect(templateCsv()).toBe('\uFEFFcodigo\r\n0000012301\r\n12302\r\n');
    expect(codesCsv(['1', '2'])).toBe('\uFEFFcodigo\r\n1\r\n2\r\n');
    expect(uploadErrorText({ status: 413 })).toBe(FILE_TOO_BIG_TEXT);
    expect(uploadErrorText({ status: 409, error: { detail: 'El segmento está archivado' } })).toBe(
      'El segmento está archivado',
    );
  });
});
