import { describe, it, expect } from '@jest/globals';
import { DEVELOPMENT_SESSION_SECRET, resolveSessionSecret } from '../../src/config/sessionSecret.js';

describe('resolveSessionSecret', () => {
  it('returns the configured secret', () => {
    expect(resolveSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: 'abc' })).toBe('abc');
  });

  it('refuses to start in production without a secret', () => {
    expect(() => resolveSessionSecret({ NODE_ENV: 'production' })).toThrow(/SESSION_SECRET/);
    expect(() => resolveSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: '' })).toThrow(/SESSION_SECRET/);
  });

  it('falls back to the development default outside production', () => {
    expect(resolveSessionSecret({ NODE_ENV: 'development' })).toBe(DEVELOPMENT_SESSION_SECRET);
    expect(resolveSessionSecret({})).toBe(DEVELOPMENT_SESSION_SECRET);
  });
});
