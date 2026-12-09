// POST /v1/events (CONTRACT.md § 4): each event is checked on its own, and a wrong one is
// rejected with its reason (§ 4.5); the others are accepted, once each.

import { EVENT_TYPES, eventSchema } from './contract.ts';
import type { MockState } from './state.ts';

type EventsAnswer = { accepted: string[]; rejected: { id: string; reason: string }[] };

export function takeEvents(events: unknown[], state: MockState): EventsAnswer {
  const answer: EventsAnswer = { accepted: [], rejected: [] };
  for (const raw of events) {
    const id = typeof raw === 'object' && raw && 'id' in raw ? String(raw.id) : '';
    const reason = rejectionOf(raw, state);
    if (reason) answer.rejected.push({ id, reason });
    else answer.accepted.push(id);
  }
  return answer;
}

// Why the event is rejected, or null when it is taken (and its effect applied).
function rejectionOf(raw: unknown, state: MockState): string | null {
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return `invalid field "${issue.path.join('.')}": ${issue.message}`;
  }
  const event = parsed.data;
  if (!(event.type in EVENT_TYPES)) return `unknown type "${event.type}"`;
  const rule = EVENT_TYPES[event.type as keyof typeof EVENT_TYPES];
  if (rule.villager && !event.villagerId) return `villagerId is required for "${event.type}"`;
  if (event.villagerId && state.isErased(event.villagerId)) return 'villager erased';
  const payload = rule.payload.safeParse(event.payload);
  if (!payload.success) {
    const issue = payload.error.issues[0];
    return `invalid payload field "${issue.path.join('.')}": ${issue.message}`;
  }
  if (event.type === 'stock_changed' && Number(event.payload.quantity) < 0) {
    return 'negative stock';
  }
  // Received twice: accepted again, but counted once.
  if (!state.firstTime(event.id)) return null;

  if (event.type === 'stock_changed') {
    state.setStock(
      String(event.payload.productId),
      Number(event.payload.quantity),
      event.occurredAt,
    );
  }
  if (event.type === 'reco_dismissed' && event.villagerId) {
    state.dismiss(event.villagerId, String(event.payload.productId));
  }
  return null;
}
