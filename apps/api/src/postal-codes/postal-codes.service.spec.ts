import { expect, it, vi } from 'vitest';

const cep = vi.fn();
vi.mock('cep-promise', () => ({ default: (...args: unknown[]) => cep(...args) }));

const { PostalCodesService } = await import('./postal-codes.service.js');

/** What cep-promise rejects with when every provider failed. */
const providersFailed = (...messages: string[]) => ({
  type: 'service_error',
  errors: messages.map((message) => ({ service: 'provider', message })),
});

async function lookupError(code: string) {
  return new PostalCodesService().lookup(code).then(
    () => null,
    (e: unknown) => e as { code: string; getStatus: () => number },
  );
}

it('maps the provider answer to the API shape', async () => {
  cep.mockResolvedValue({
    cep: '88302000',
    state: 'SC',
    city: 'Itajaí',
    neighborhood: 'Centro',
    street: 'Rua Brusque',
    service: 'brasilapi',
  });
  await expect(new PostalCodesService().lookup('88302000')).resolves.toEqual({
    postalCode: '88302000',
    street: 'Rua Brusque',
    district: 'Centro',
    city: 'Itajaí',
    state: 'SC',
  });
});

it('answers 404 when a provider says the CEP does not exist', async () => {
  cep.mockImplementation(() =>
    Promise.reject(
      providersFailed(
        'Erro ao se conectar com o serviço WideNet.',
        'CEP não encontrado na base do BrasilAPI.',
      ),
    ),
  );
  const error = await lookupError('99999999');
  expect(error?.code).toBe('NOT_FOUND');
  expect(error?.getStatus()).toBe(404);
});

it('answers 503 when every provider is unreachable', async () => {
  cep.mockImplementation(() =>
    Promise.reject(providersFailed('Erro ao se conectar com o serviço ViaCEP.')),
  );
  const error = await lookupError('88302000');
  expect(error?.code).toBe('POSTAL_CODE_LOOKUP_FAILED');
  expect(error?.getStatus()).toBe(503);
});
