import { BatchSummary } from '../../../shared/models/delivery.models';
import {
  attentionItems,
  attendedItems,
  batchLabel,
  batchProgress,
  isHighReturn,
  laneBatches,
  truckPosition,
  loadedBatchesText,
  returnRatio,
  tableBatches,
  summarizeDay,
} from './delivery-day';

function batch(over: Partial<BatchSummary> = {}): BatchSummary {
  return {
    batchId: 1,
    batchDate: '2026-12-19',
    series: 1,
    number: 1246,
    deliveryTeamId: 7,
    vehiclePlate: 'ABC-123',
    driverName: 'Luis Ramos',
    helperNames: [],
    statusCode: 'IN_ROUTE',
    totalAmount: 1000,
    totalWeight: 0,
    returnedAmount: 0,
    netAmount: 1000,
    returnedQuantity: 0,
    returnedProductCount: 0,
    totalItems: 10,
    statusCounts: { pending: 4, delivered: 5, partial: 1, rejected: 0 },
    itemsProgressPercentage: 60,
    chargeAmount: 0,
    amountToCollect: 1000,
    ...over,
  };
}

describe('delivery-day', () => {
  it('avance de una planilla y sin comprobantes', () => {
    expect(attendedItems(batch())).toBe(6);
    expect(batchProgress(batch())).toBe(0.6);
    const empty = batch({
      totalItems: 0,
      statusCounts: { pending: 0, delivered: 0, partial: 0, rejected: 0 },
    });
    expect(batchProgress(empty)).toBe(0);
  });

  it('devolución alta solo por encima del 5 %', () => {
    expect(returnRatio(batch({ returnedAmount: 50 }))).toBe(0.05);
    expect(isHighReturn(batch({ returnedAmount: 50 }))).toBe(false);
    expect(isHighReturn(batch({ returnedAmount: 51 }))).toBe(true);
    expect(isHighReturn(batch({ totalAmount: 0, returnedAmount: 0 }))).toBe(false);
  });

  it('totales del día por estado y equipo', () => {
    const s = summarizeDay([
      batch(),
      batch({
        batchId: 2,
        statusCode: 'OPEN',
        deliveryTeamId: null,
        vehiclePlate: null,
        driverName: null,
      }),
      batch({ batchId: 3, statusCode: 'OPEN' }),
      batch({ batchId: 4, statusCode: 'SETTLED', returnedAmount: 100 }),
    ]);
    expect(s).toEqual(
      expect.objectContaining({
        batches: 4,
        withoutTeam: 1,
        waiting: 1,
        inRoute: 1,
        settled: 1,
        totalItems: 40,
        totalAmount: 4000,
        returnedAmount: 100,
        returnedRatio: 0.025,
      }),
    );
    expect(s.items).toEqual({ pending: 16, delivered: 20, partial: 4, rejected: 0 });
  });

  it('día vacío sin divisiones por cero', () => {
    expect(summarizeDay([]).returnedRatio).toBe(0);
  });

  it('textos', () => {
    expect(batchLabel({ series: 1, number: 1246 })).toBe('1-1246');
    expect(loadedBatchesText(1)).toBe('1 planilla cargada por el ERP');
    expect(loadedBatchesText(12)).toBe('12 planillas cargadas por el ERP');
  });

  it('carriles: solo con equipo, en ruta → abiertas → liquidadas y por número', () => {
    const lanes = laneBatches([
      batch({ batchId: 1, number: 9, statusCode: 'SETTLED' }),
      batch({ batchId: 2, number: 5, statusCode: 'OPEN' }),
      batch({ batchId: 3, number: 7, statusCode: 'IN_ROUTE' }),
      batch({ batchId: 4, number: 3, statusCode: 'IN_ROUTE' }),
      batch({ batchId: 5, number: 1, statusCode: 'OPEN', deliveryTeamId: null }),
    ]);
    expect(lanes.map((b) => b.batchId)).toEqual([4, 3, 2, 1]);
  });

  it('posición del camión', () => {
    expect(truckPosition(batch({ statusCode: 'OPEN' }))).toBe(0);
    expect(truckPosition(batch({ statusCode: 'SETTLED' }))).toBe(1);
    expect(truckPosition(batch())).toBe(0.6);
  });

  it('atención: sin equipo, devolución alta y rechazados, en ese orden', () => {
    const soles = (n: number) => `S/ ${n}`;
    const pct = (n: number) => `${n.toFixed(1)} %`;
    const items = attentionItems(
      [
        batch({
          batchId: 1,
          number: 20,
          returnedAmount: 80,
          statusCounts: { pending: 4, delivered: 4, partial: 0, rejected: 2 },
        }),
        batch({
          batchId: 2,
          number: 10,
          statusCode: 'OPEN',
          deliveryTeamId: null,
          driverName: null,
        }),
        batch({
          batchId: 3,
          number: 30,
          statusCounts: { pending: 8, delivered: 1, partial: 0, rejected: 1 },
        }),
      ],
      soles,
      pct,
    );
    expect(items.map((i) => i.kind)).toEqual(['no-team', 'high-return', 'rejected']);
    expect(items[0].title).toBe('1-10 sin equipo');
    expect(items[0].detail).toBe('10 comprobantes · S/ 1000');
    expect(items[1].title).toBe('1-20 con 8.0 % devuelto');
    expect(items[1].detail).toBe('S/ 80 · Luis Ramos');
    expect(items[2]).toEqual(
      expect.objectContaining({
        title: '3 comprobantes rechazados',
        detail: 'En 2 planillas',
        batchId: null,
      }),
    );
  });

  it('atención vacía: todo en orden', () => {
    expect(attentionItems([batch()], String, String)).toEqual([]);
  });

  it('tabla: orden por grupo y filtro en el navegador', () => {
    const all = [
      batch({ batchId: 1, number: 4, statusCode: 'SETTLED' }),
      batch({ batchId: 2, number: 3, statusCode: 'IN_ROUTE' }),
      batch({ batchId: 3, number: 2, statusCode: 'OPEN' }),
      batch({ batchId: 4, number: 9, statusCode: 'OPEN', deliveryTeamId: null }),
      batch({ batchId: 5, number: 1, statusCode: 'OPEN', deliveryTeamId: null }),
    ];
    expect(tableBatches(all, 'all').map((b) => b.batchId)).toEqual([5, 4, 3, 2, 1]);
    expect(tableBatches(all, 'no-team').map((b) => b.batchId)).toEqual([5, 4]);
    expect(tableBatches(all, 'open').map((b) => b.batchId)).toEqual([3]);
    expect(tableBatches(all, 'settled').map((b) => b.batchId)).toEqual([1]);
  });
});
