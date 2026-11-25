import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase, testPrisma as prisma } from '../../test/db.js';
import { getCurrentConsents, recordConsent } from './consent.service.js';

afterAll(() => prisma.$disconnect());

describe('Consent', () => {
  beforeEach(resetDatabase);

  it('reads the latest row of each purpose as the current choice', async () => {
    await prisma.villager.create({
      data: { id: 'V-1', pseudonym: 'Villager-00000001', origin: 'SIGNUP' },
    });
    await prisma.consent.createMany({
      data: [
        {
          villagerId: 'V-1',
          purpose: 'ANALYTICS',
          granted: true,
          textVersion: '1',
          createdAt: new Date('2026-01-01'),
        },
        {
          villagerId: 'V-1',
          purpose: 'ANALYTICS',
          granted: false,
          textVersion: '1',
          createdAt: new Date('2026-02-01'),
        },
        {
          villagerId: 'V-1',
          purpose: 'PERSONALIZATION',
          granted: false,
          textVersion: '1',
          createdAt: new Date('2026-01-01'),
        },
        {
          villagerId: 'V-1',
          purpose: 'PERSONALIZATION',
          granted: true,
          textVersion: '2',
          createdAt: new Date('2026-03-01'),
        },
      ],
    });

    expect(await getCurrentConsents('V-1')).toEqual({ ANALYTICS: false, PERSONALIZATION: true });
  });

  it('counts a purpose never answered as not granted, and only appends', async () => {
    await prisma.villager.create({
      data: { id: 'V-1', pseudonym: 'Villager-00000001', origin: 'SIGNUP' },
    });

    expect(await getCurrentConsents('V-1')).toEqual({ ANALYTICS: false, PERSONALIZATION: false });

    await recordConsent({
      villagerId: 'V-1',
      purpose: 'ANALYTICS',
      granted: true,
      textVersion: '1',
    });
    await recordConsent({
      villagerId: 'V-1',
      purpose: 'ANALYTICS',
      granted: false,
      textVersion: '1',
    });

    expect(await prisma.consent.count()).toBe(2);
    expect((await getCurrentConsents('V-1')).ANALYTICS).toBe(false);
  });
});
