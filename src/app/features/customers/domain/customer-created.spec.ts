import { CUSTOMER_CREATED_STATE_KEY, readCustomerCreatedState } from './customer-created';

describe('readCustomerCreatedState', () => {
  it('lee el aviso que dejó el formulario', () => {
    const created = { customerId: 77, approvedRequestBy: 'Ana' };
    expect(readCustomerCreatedState({ [CUSTOMER_CREATED_STATE_KEY]: created })).toEqual(created);
  });

  it('sin solicitud aprobada deja null', () => {
    expect(readCustomerCreatedState({ [CUSTOMER_CREATED_STATE_KEY]: { customerId: 77 } })).toEqual({
      customerId: 77,
      approvedRequestBy: null,
    });
  });

  it('ignora cualquier otro estado', () => {
    expect(readCustomerCreatedState(null)).toBeNull();
    expect(readCustomerCreatedState({ navigationId: 3 })).toBeNull();
    expect(readCustomerCreatedState({ [CUSTOMER_CREATED_STATE_KEY]: null })).toBeNull();
    expect(
      readCustomerCreatedState({ [CUSTOMER_CREATED_STATE_KEY]: { customerId: '77' } }),
    ).toBeNull();
  });
});
