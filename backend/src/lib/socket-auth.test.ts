import type { Socket } from 'socket.io';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticateSocket } from './socket-auth.js';

const mocks = vi.hoisted(() => ({
  getStoreSession: vi.fn(),
  getBackofficeSession: vi.fn(),
  getBackofficeDataSession: vi.fn(),
}));

vi.mock('../modules/auth/auth.service.js', () => ({
  getStoreSession: mocks.getStoreSession,
}));

vi.mock('../modules/backoffice-auth/backoffice-auth.service.js', () => ({
  getBackofficeSession: mocks.getBackofficeSession,
}));

vi.mock('../modules/backoffice-data/backoffice-data-auth.service.js', () => ({
  getBackofficeDataSession: mocks.getBackofficeDataSession,
}));

function createSocket(cookie?: string): Socket {
  return {
    handshake: {
      headers: { cookie },
    },
  } as unknown as Socket;
}

describe('authenticateSocket', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getStoreSession.mockResolvedValue(null);
    mocks.getBackofficeSession.mockResolvedValue(null);
    mocks.getBackofficeDataSession.mockResolvedValue(null);
  });

  it('rejects a connection without cookies', async () => {
    const identity = await authenticateSocket(createSocket());

    expect(identity).toBeNull();
    expect(mocks.getStoreSession).not.toHaveBeenCalled();
    expect(mocks.getBackofficeSession).not.toHaveBeenCalled();
    expect(mocks.getBackofficeDataSession).not.toHaveBeenCalled();
  });

  it('authenticates a villager using the store session', async () => {
    mocks.getStoreSession.mockResolvedValue({
      account: { role: 'CUSTOMER', villagerId: 'villager-123' },
    });

    const identity = await authenticateSocket(createSocket('fs_store=valid-token'));

    expect(identity).toEqual({
      type: 'villager',
      villagerId: 'villager-123',
    });
    expect(mocks.getStoreSession).toHaveBeenCalledWith('valid-token');
  });

  it('rejects a customer without a villager ID', async () => {
    mocks.getStoreSession.mockResolvedValue({
      account: { role: 'CUSTOMER', villagerId: null },
    });

    const identity = await authenticateSocket(createSocket('fs_store=valid-token'));

    expect(identity).toBeNull();
  });

  it('rejects a non-customer store session', async () => {
    mocks.getStoreSession.mockResolvedValue({
      account: { role: 'ADMIN', villagerId: null },
    });

    const identity = await authenticateSocket(createSocket('fs_store=valid-token'));

    expect(identity).toBeNull();
  });

  it.each(['ADMIN', 'STORE_MANAGER'] as const)(
    'authenticates back-office role %s',
    async (role) => {
      mocks.getBackofficeSession.mockResolvedValue({ role });

      const identity = await authenticateSocket(createSocket('fs_backoffice=valid-token'));

      expect(identity).toEqual({ type: 'backoffice', role });
      expect(mocks.getBackofficeSession).toHaveBeenCalledWith('valid-token');
    },
  );

  it.each(['DATA_STEWARD', 'PRODUCT_ANALYST'] as const)(
    'authenticates data back-office role %s',
    async (role) => {
      mocks.getBackofficeDataSession.mockResolvedValue({ role });

      const identity = await authenticateSocket(createSocket('fs_backoffice_data=valid-token'));

      expect(identity).toEqual({ type: 'backoffice', role });
      expect(mocks.getBackofficeDataSession).toHaveBeenCalledWith('valid-token');
    },
  );

  it('rejects an invalid back-office session', async () => {
    const identity = await authenticateSocket(createSocket('fs_backoffice=invalid-token'));

    expect(identity).toBeNull();
  });

  it('rejects an invalid data back-office session', async () => {
    const identity = await authenticateSocket(createSocket('fs_backoffice_data=invalid-token'));

    expect(identity).toBeNull();
  });

  it('decodes cookie values before validating the session', async () => {
    mocks.getStoreSession.mockResolvedValue({
      account: { role: 'CUSTOMER', villagerId: 'villager-123' },
    });

    await authenticateSocket(createSocket('fs_store=token%2D123'));

    expect(mocks.getStoreSession).toHaveBeenCalledWith('token-123');
  });

  it('handles malformed cookie encoding safely', async () => {
    const identity = await authenticateSocket(createSocket('fs_store=%E0%A4%A'));

    expect(identity).toBeNull();
    expect(mocks.getStoreSession).not.toHaveBeenCalled();
  });

  it('prefers a valid back-office session when multiple cookies exist', async () => {
    mocks.getBackofficeSession.mockResolvedValue({ role: 'ADMIN' });

    const identity = await authenticateSocket(
      createSocket('fs_backoffice=admin-token; fs_store=store-token'),
    );

    expect(identity).toEqual({ type: 'backoffice', role: 'ADMIN' });
    expect(mocks.getStoreSession).not.toHaveBeenCalled();
  });
});
