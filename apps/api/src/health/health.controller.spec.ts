import { HealthResponse } from '@s2t/shared';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('returns a valid health payload', () => {
    const result = new HealthController().check();
    expect(HealthResponse.parse(result).status).toBe('ok');
  });
});
