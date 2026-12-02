import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryBackend } from '../../src/data/InMemoryBackend';

// The module holds the active backend in module scope, so each test needs a
// fresh copy to observe the unconfigured state.
beforeEach(() => {
  vi.resetModules();
});

describe('backend', () => {
  it('throws an actionable error when nothing has been configured', async () => {
    const { backend } = await import('../../src/data/backend');
    expect(() => backend()).toThrow('Backend not configured');
  });

  it('returns whatever was configured', async () => {
    const { backend, configureBackend } = await import('../../src/data/backend');
    const configured = createInMemoryBackend();
    configureBackend(configured);

    expect(backend()).toBe(configured);
  });

  it('lets a later call replace the active backend', async () => {
    const { backend, configureBackend } = await import('../../src/data/backend');
    configureBackend(createInMemoryBackend());
    const replacement = createInMemoryBackend();
    configureBackend(replacement);

    expect(backend()).toBe(replacement);
  });
});
