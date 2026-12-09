import { prisma } from '../../lib/db.js';
import { recordVillagerEvents } from '../outbox/outbox.service.js';
import type { Reactions } from './recommendations.schemas.js';

/**
 * Stores the villager's reactions to the lists for the AI (CONTRACT.md § 4.4). A visitor's are
 * dropped, like a villager's without the PERSONALIZATION consent (recordVillagerEvents checks it).
 */
export async function recordReactions(
  villagerId: string | null,
  reactions: Reactions,
): Promise<void> {
  if (!villagerId) return;
  await prisma.$transaction((tx) => recordVillagerEvents(tx, villagerId, reactions));
}
