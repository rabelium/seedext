import type { ItemRelation } from '../../persistence/entities';
import type {
  RelationshipBatch,
  RelationshipInput,
  RelationshipContext,
} from '../types';

export class RelationshipHelper {
  private static validEndpoints(
    link: RelationshipBatch['links'][number],
    from: RelationshipInput['items'][number] | null,
    to: RelationshipInput['items'][number],
    meetingId: string,
  ): boolean {
    const current = from?.meetingId === meetingId;
    const historical = to.meetingId !== meetingId;
    if (link.kind === 'UPDATES')
      return (
        from === null &&
        historical &&
        to.type === 'action' &&
        link.observation !== null
      );
    if (!from || link.observation !== null || link.proposal !== null)
      return false;
    switch (link.kind) {
      case 'BLOCKS':
        return (
          from.type === 'action' &&
          to.type === 'action' &&
          (current || !historical)
        );
      case 'SUPERSEDES':
        return (
          current &&
          historical &&
          from.type === 'decision' &&
          to.type === 'decision'
        );
      case 'RESULTS_FROM':
        return current && from.type === 'action' && to.type === 'decision';
    }
  }

  static resolve(
    { meeting, items, positions }: RelationshipContext,
    batch: RelationshipBatch,
  ): Omit<ItemRelation, 'id'>[] {
    const links = new Map<string, Omit<ItemRelation, 'id'>>();
    const conflicts = new Set<string>();
    for (const link of batch.links) {
      const { kind, source, target, observation, proposal } = link;
      const from = source === null ? null : items[source - 1];
      const to = items[target - 1];
      if (
        !to ||
        from === undefined ||
        from === to ||
        link.evidence.some((n) => !positions.has(n))
      )
        continue;
      if (!this.validEndpoints(link, from, to, meeting.id)) continue;
      const key = JSON.stringify([kind, source, target]);
      if (conflicts.has(key)) continue;
      const prior = links.get(key);
      if (
        prior &&
        (prior.observation !== observation || prior.proposedStatus !== proposal)
      ) {
        links.delete(key);
        conflicts.add(key);
        continue;
      }
      const pending = from?.review === 'pending' || to.review === 'pending';
      links.set(key, {
        organizationId: meeting.organizationId,
        detectedIn: meeting.id,
        sourceMeetingId: from?.meetingId ?? meeting.id,
        sourceId: from?.id ?? null,
        targetId: to.id,
        kind,
        evidence: [
          ...new Set([...(prior?.evidence ?? []), ...link.evidence]),
        ].sort((a, b) => a - b),
        observation,
        proposedStatus: proposal,
        reason:
          prior?.reason ??
          link.reason ??
          (pending
            ? 'Confirm the linked items and review this relationship.'
            : null),
      });
    }
    if (batch.links.length && !links.size)
      throw new Error('No valid relationship candidates');
    return [...links.values()];
  }
}
