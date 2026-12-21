import type { RetrievalEdge } from '../../graph';
import type { RelationshipInput } from '../types';

export class RetrievalHelper {
  static readonly historyOffset = 100;
  private static readonly maxHistoryBytes = 12_288;
  private static readonly maxItems = 20;
  private static readonly stop = new Set(
    'les des une pour par ces entre sur aussi avec dans mais aux nous vous mon que qui sans tous tout est elle son cette sont avant comme plus ses apres leur ont pas sous fait partir the and for with from this that are'.split(
      ' ',
    ),
  );

  private static terms(text: string): Set<string> {
    const words =
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .match(/\p{L}{3,}|\d+/gu) ?? [];
    return new Set(
      words
        .filter((word) => !this.stop.has(word))
        .map((word) => word.slice(0, 6)),
    );
  }

  static query(turns: RelationshipInput['turns']): string {
    return [...this.terms(turns.map((t) => t.text).join(' '))]
      .slice(0, 128)
      .map((word) => (word.length === 6 ? word + ':*' : word))
      .join(' | ');
  }

  static rank(
    { meeting, turns, items }: RelationshipInput,
    edges: readonly RetrievalEdge[] = [],
  ): RelationshipInput['items'] {
    if (!items.length) return [];
    // A reply often contains only "yes" or a date. Keep the question and reply together.
    const windows = turns.map(({ speaker }, index) => ({
      speaker,
      words: this.terms(
        turns
          .slice(Math.max(0, index - 1), index + 2)
          .map((t) => t.text)
          .join(' '),
      ),
    }));
    const vocabulary = this.terms(
      [meeting.title, ...turns.map((t) => t.text)].join(' '),
    );
    const frequency = new Map<string, number>();
    const documents = items.map((item) => {
      const terms = this.terms(item.summary);
      for (const word of terms)
        frequency.set(word, (frequency.get(word) ?? 0) + 1);
      return { item, terms };
    });
    const scores = new Map<string, number>();
    for (const { item, terms } of documents) {
      let best = 0;
      const weights = [...terms].map(
        (word) =>
          [
            word,
            Math.log((items.length + 1) / ((frequency.get(word) ?? 0) + 0.5)) +
              0.2,
          ] as const,
      );
      for (const { speaker, words } of windows) {
        let match = 0;
        for (const [word, weight] of weights)
          if (words.has(word)) match += weight;
        best = Math.max(
          best,
          match * (item.assignees.includes(speaker) ? 1.5 : 1),
        );
      }
      const topics = this.terms(
        [
          item.title,
          ...(item.profile?.topics ?? []),
          ...(item.profile?.entities ?? []),
        ].join(' '),
      );
      const overlap = [...topics].filter((word) => vocabulary.has(word)).length;
      scores.set(
        item.id,
        best / Math.sqrt(3 + terms.size) +
          Math.min(overlap, 4) * 0.025 +
          Math.min(item.relevance ?? 0, 1) * 0.05,
      );
    }
    // A single hop can boost a dependency. Never follow an edge outside the authorized set.
    const boosted = new Map(scores);
    for (const { source, target } of edges) {
      const a = scores.get(source);
      const b = scores.get(target);
      if (a === undefined || b === undefined) continue;
      boosted.set(source, Math.max(boosted.get(source)!, a + b * 0.12));
      boosted.set(target, Math.max(boosted.get(target)!, b + a * 0.12));
    }
    return this.limit(
      items.toSorted((a, b) => boosted.get(b.id)! - boosted.get(a.id)!),
    );
  }

  // Explicit allowlist. Database IDs, grants, profiles and earlier evidence
  // are only used locally. Byte accounting includes metadata and delimiters.
  private static row(item: RelationshipInput['items'][number], index: number) {
    return [
      this.historyOffset + index + 1,
      item.type,
      item.summary,
      item.assignees,
      item.title,
      item.startedAt,
      item.deadline,
      item.workStatus,
      item.review,
    ] as const;
  }

  static history(items: RelationshipInput['items']) {
    return items.map((item, index) => this.row(item, index));
  }

  static limit(items: RelationshipInput['items']): RelationshipInput['items'] {
    const selected: RelationshipInput['items'] = [];
    let remaining = this.maxHistoryBytes - 2;
    for (const item of items) {
      const cost =
        Buffer.byteLength(JSON.stringify(this.row(item, selected.length))) +
        (selected.length ? 1 : 0);
      if (cost > remaining) continue;
      selected.push(item);
      remaining -= cost;
      if (selected.length === this.maxItems) break;
    }
    return selected;
  }
}
