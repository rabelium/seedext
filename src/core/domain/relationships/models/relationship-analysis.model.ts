import type { AnalysisPath } from './analysis-path.interface';
import type { RelationshipRecord } from './relationship-record.interface';

export class RelationshipAnalysis {
  readonly paths: AnalysisPath[] = [];

  constructor(itemId: string, links: RelationshipRecord[]) {
    const routes = new Map<
      string,
      { kind: AnalysisPath['kind']; target: RelationshipRecord['target'] }[]
    >();
    const add = (
      from: string,
      kind: AnalysisPath['kind'],
      target: RelationshipRecord['target'],
    ) => {
      const entries = routes.get(from) ?? [];
      entries.push({ kind, target });
      routes.set(from, entries);
    };

    for (const link of links) {
      const { source, target, kind, sourceStatus, targetStatus } = link;
      if (link.pending || link.suggested || !source.itemId || !source.type)
        continue;
      const origin = { ...source, itemId: source.itemId, type: source.type };
      if (
        kind === 'BLOCKS' &&
        sourceStatus === 'open' &&
        targetStatus === 'open'
      ) {
        add(source.itemId, 'dependent', target);
        add(target.itemId, 'prerequisite', origin);
      } else if (kind === 'SUPERSEDES') {
        add(source.itemId, 'earlier', target);
        add(target.itemId, 'later', origin);
      } else if (kind === 'RESULTS_FROM' && sourceStatus === 'open') {
        add(target.itemId, 'outcome', origin);
      }
    }

    // One shortest visible explanation per item, even for converging chains.
    // Never switch direction through a shared prerequisite or an older decision.
    const seen = new Set([itemId]);
    const queue: { id: string; path?: AnalysisPath }[] = [{ id: itemId }];
    for (const { id, path } of queue) {
      for (const { kind, target } of routes.get(id) ?? []) {
        if (seen.has(target.itemId)) continue;
        if (path && path.kind !== kind && kind !== 'outcome') continue;
        seen.add(target.itemId);
        const next = { kind, steps: [...(path?.steps ?? []), target] };
        this.paths.push(next);
        if (kind !== 'outcome') queue.push({ id: target.itemId, path: next });
      }
    }
  }
}
