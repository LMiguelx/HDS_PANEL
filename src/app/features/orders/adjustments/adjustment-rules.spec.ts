import { describe, expect, it } from 'vitest';
import {
  AdjustmentDraft,
  AdjustmentRule,
  applyRule,
  draftFromRule,
  draftProblem,
  effectText,
  emptyDraft,
  groupRules,
  parseAmount,
  replacedRule,
  ruleFromDraft,
  rulesForProducts,
  scopeWithReason,
  toCommand,
  winningRule,
  withoutLineRules,
} from './adjustment-rules';

const NAMES = {
  products: [{ productId: 102, name: 'AJINOMEN', code: '0101450', brandId: 1, brandName: 'AJI' }],
  brandName: 'AJI',
  customerTypeName: 'Mayorista',
};
const BONUS = { productId: 109, code: '9101990', name: 'MISKY', brandName: 'AJI', stock: 2 };

const make = (preset: Partial<AdjustmentDraft>): AdjustmentRule =>
  ruleFromDraft(emptyDraft(preset), NAMES);
/** Los espacios duros de Intl y del % se comparan como espacios normales. */
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

const listPrice = make({ customerTypeId: 2, reason: ' Por volumen ' });
const manualPrice = make({ scope: 'LINE', productId: 102, priceMode: 'MANUAL', value: '27' });
const brandDiscount = make({ type: 'DISCOUNT', scope: 'BRAND', brandId: 1, value: '3' });
const orderDiscount = make({ type: 'DISCOUNT', value: '2' });
const bonus = make({ type: 'BONUS', bonus: BONUS, value: '2' });

describe('textos de las reglas', () => {
  it('describe el efecto de cada tipo', () => {
    expect(effectText(listPrice)).toBe('Precio de lista Mayorista');
    expect(plain(effectText(manualPrice))).toBe('Precio manual S/ 27.00');
    expect(plain(effectText(make({ priceMode: 'MANUAL', value: '1.2345' })))).toBe(
      'Precio manual S/ 1.2345',
    );
    expect(plain(effectText(make({ priceMode: 'PERCENT', value: '-5' })))).toBe(
      '−5 % sobre la lista',
    );
    expect(plain(effectText(make({ priceMode: 'PERCENT', value: '3' })))).toBe(
      '+3 % sobre la lista',
    );
    expect(plain(effectText(brandDiscount))).toBe('Descuento manual 3 %');
    expect(plain(effectText(make({ type: 'DISCOUNT', discountMode: 'AMOUNT', value: '50' })))).toBe(
      'Descuento manual S/ 50.00',
    );
    expect(effectText(bonus)).toBe('2 × MISKY');
  });

  it('agrega el motivo al alcance', () => {
    expect(scopeWithReason(listPrice)).toBe('Todo el pedido · Por volumen');
    expect(scopeWithReason(brandDiscount)).toBe('Marca AJI');
    expect(scopeWithReason(manualPrice)).toBe('AJINOMEN');
    expect(scopeWithReason(bonus)).toBe('Bonificación');
  });

  it('agrupa en orden y de más a menos específico', () => {
    const groups = groupRules([bonus, orderDiscount, listPrice, brandDiscount, manualPrice]);
    expect(groups.map((g) => g.label)).toEqual([
      'Precio',
      'Descuento manual',
      'Bonificación manual',
    ]);
    expect(groups[0].rules).toEqual([manualPrice, listPrice]);
    expect(groups[1].rules).toEqual([brandDiscount, orderDiscount]);
  });
});

describe('mismo lugar', () => {
  const other = make({ type: 'DISCOUNT', value: '9' });

  it('reemplaza la regla del mismo lugar y deja las demás', () => {
    expect(applyRule([orderDiscount, brandDiscount], other, null)).toEqual([brandDiscount, other]);
    expect(replacedRule([orderDiscount], other, null)).toBe(orderDiscount);
  });

  it('al editar quita la editada aunque cambie de lugar, y también la que pisa', () => {
    expect(applyRule([orderDiscount, brandDiscount], other, brandDiscount)).toEqual([other]);
    expect(replacedRule([orderDiscount, brandDiscount], other, brandDiscount)).toBe(orderDiscount);
    expect(replacedRule([orderDiscount], other, orderDiscount)).toBeNull();
  });

  it('quita solo las reglas de línea del producto', () => {
    expect(withoutLineRules([manualPrice, listPrice, bonus], 102)).toEqual([listPrice, bonus]);
    expect(withoutLineRules([bonus], 109)).toEqual([bonus]);
  });
});

describe('winningRule', () => {
  const otherBrand = make({ type: 'DISCOUNT', scope: 'BRAND', brandId: 2, value: '5' });

  it('elige por alcance y objetivo', () => {
    const rules = [listPrice, manualPrice, brandDiscount, otherBrand];
    const product = { productId: 102, brandId: 2 };
    expect(winningRule(rules, 'PRICE', 'LINE', product)).toBe(manualPrice);
    expect(winningRule(rules, 'PRICE', 'ORDER', product)).toBe(listPrice);
    expect(winningRule(rules, 'DISCOUNT', 'BRAND', product)).toBe(otherBrand);
    expect(winningRule(rules, 'DISCOUNT', null, product)).toBeNull();
  });

  it('sin marca conocida solo afirma si hay una única regla de marca', () => {
    const product = { productId: 1, brandId: null };
    expect(winningRule([brandDiscount], 'DISCOUNT', 'BRAND', product)).toBe(brandDiscount);
    expect(winningRule([brandDiscount, otherBrand], 'DISCOUNT', 'BRAND', product)).toBeNull();
  });
});

describe('draftProblem', () => {
  const problem = (preset: Partial<AdjustmentDraft>) => draftProblem(emptyDraft(preset), [101]);

  it.each<[Partial<AdjustmentDraft>, string | null]>([
    [{ scope: 'LINE' }, 'Elige el producto'],
    [{ type: 'BONUS' }, 'Elige el producto'],
    [{ type: 'DISCOUNT' }, 'Escribe el valor'],
    [{ type: 'DISCOUNT', value: 'abc' }, 'Escribe el valor'],
    [{ type: 'BONUS', bonus: BONUS, value: '0' }, 'La cantidad debe ser mayor a 0'],
    [
      { type: 'BONUS', bonus: { ...BONUS, productId: 101 }, value: '1' },
      'Ese producto se vende en el pedido: no puede bonificarse también',
    ],
    [{ priceMode: 'MANUAL', value: '0' }, 'El precio debe ser mayor a 0'],
    [{ priceMode: 'PERCENT', value: '0' }, 'El % debe ser distinto de 0 y mayor a −100'],
    [{ priceMode: 'PERCENT', value: '−100' }, 'El % debe ser distinto de 0 y mayor a −100'],
    [{ type: 'DISCOUNT', value: '100.5' }, 'El % va de 0 a 100'],
    [{ type: 'DISCOUNT', discountMode: 'AMOUNT', value: '-1' }, 'El monto debe ser mayor a 0'],
    [{ priceMode: 'MANUAL', value: '1.23456' }, 'Demasiados decimales'],
    [{ type: 'DISCOUNT', value: '1.234' }, 'Demasiados decimales'],
    [{ type: 'BONUS', bonus: BONUS, value: '1.2345' }, 'Demasiados decimales'],
    [{ priceMode: 'MANUAL', value: '27.5000' }, null],
    [{ type: 'DISCOUNT', value: '100' }, null],
    [{ customerTypeId: 2 }, null],
  ])('%o → %s', (preset, expected) => {
    expect(problem(preset)).toBe(expected);
  });
});

describe('números y comandos', () => {
  it('acepta coma decimal y el signo tipográfico', () => {
    expect(parseAmount(' −5,5 ')).toBe(-5.5);
    expect(parseAmount('1,200.50')).toBeNull();
    expect(parseAmount('')).toBeNull();
  });

  it('envía solo los campos de cada caso', () => {
    expect(toCommand(listPrice)).toEqual({
      type: 'PRICE',
      scope: 'ORDER',
      productId: null,
      brandId: null,
      priceMode: 'CUSTOMER_TYPE',
      customerTypeId: 2,
      discountMode: null,
      value: null,
      reason: 'Por volumen',
    });
    expect(toCommand(bonus)).toEqual({
      type: 'BONUS',
      scope: null,
      productId: 109,
      brandId: null,
      priceMode: null,
      customerTypeId: null,
      discountMode: null,
      value: 2,
      reason: null,
    });
  });

  it('una regla ida y vuelta por el borrador queda igual', () => {
    for (const rule of [listPrice, manualPrice, brandDiscount, orderDiscount, bonus]) {
      expect(ruleFromDraft(draftFromRule(rule), NAMES)).toEqual(rule);
    }
  });
});

describe('rulesForProducts', () => {
  const rules = [listPrice, manualPrice, brandDiscount, bonus];

  it('quita la regla de "Un producto" si el producto salió del pedido', () => {
    expect(rulesForProducts(rules, [101])).toEqual([listPrice, brandDiscount, bonus]);
  });

  it('conserva todas mientras el producto siga', () => {
    expect(rulesForProducts(rules, [101, 102])).toEqual(rules);
  });
});
