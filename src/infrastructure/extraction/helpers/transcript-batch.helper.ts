import type {
  ExtractionBatch,
  ExtractionInput,
  ExtractionResult,
} from '../types';

export class TranscriptBatchHelper {
  private static readonly maxBytes = 32_768;
  private static readonly overlap = 6;
  private static readonly maxBatches = 12;

  static split(turns: ExtractionInput['turns']): ExtractionInput['turns'][] {
    const sizes = turns.map(
      ({ position, speaker, text }) =>
        Buffer.byteLength(JSON.stringify([position, speaker, text])) + 1,
    );
    const batches: ExtractionInput['turns'][] = [];
    let next = 0;
    while (next < turns.length) {
      let start = next;
      let bytes = sizes[next] + 1;
      if (bytes > this.maxBytes || batches.length >= this.maxBatches)
        throw new Error('Transcript exceeds extraction budget');
      while (
        start > 0 &&
        next - start < this.overlap &&
        bytes + sizes[start - 1] <= this.maxBytes
      ) {
        bytes += sizes[--start];
      }
      next++;
      while (next < turns.length && bytes + sizes[next] <= this.maxBytes) {
        bytes += sizes[next++];
      }
      batches.push(turns.slice(start, next));
    }
    return batches;
  }

  static merge(
    input: ExtractionInput,
    turns: ExtractionInput['turns'],
    previous: ExtractionResult['items'],
    batch: ExtractionBatch,
  ): ExtractionResult['items'] {
    const positions = new Set(turns.map((turn) => turn.position));
    const claimed = new Set<number>();
    const items = [...previous];
    const withdrawn = new Set(batch.withdrawn);
    for (const id of withdrawn) {
      if (!previous[id - 1]) throw new Error('Unknown withdrawal');
      claimed.add(id);
    }
    for (const { replaces, item } of batch.items) {
      const prior = replaces === null ? undefined : previous[replaces - 1];
      if (replaces !== null) {
        if (!prior || prior.type !== item.type || claimed.has(replaces))
          throw new Error('Invalid replacement');
        claimed.add(replaces);
      }
      if (
        !item.evidence.some((id) => positions.has(id)) ||
        item.evidence.some(
          (id) => !positions.has(id) && !prior?.evidence.includes(id),
        )
      )
        throw new Error('Evidence outside supplied context');
      const candidate = {
        ...this.checkAssignees(input, item),
        evidence: item.evidence.toSorted((a, b) => a - b),
      };
      if (replaces !== null) {
        items[replaces - 1] = candidate;
      } else {
        items.push(candidate);
      }
    }

    return this.deduplicate(
      items.filter((_, index) => !withdrawn.has(index + 1)),
    );
  }

  private static checkAssignees(
    input: ExtractionInput,
    item: ExtractionResult['items'][number],
  ): ExtractionResult['items'][number] {
    if (item.type === 'decision') return item;
    let uncertain = false;
    const assignees = item.assignees.filter((name) => {
      const matches = input.participants.filter(
        (person) => person === name,
      ).length;
      if (matches === 1) return true;
      uncertain = true;
      // Retain a suggested guest only when their full name appears in cited speech.
      if (matches > 1 || !/\p{L}\S*\s+\S*\p{L}/u.test(name)) return false;
      const guest = this.words(name);
      return input.turns.some(
        (turn) =>
          item.evidence.includes(turn.position) &&
          this.words(turn.text).includes(guest),
      );
    });
    if (!uncertain) return item;
    const reason = input.language.startsWith('fr')
      ? 'Confirmer l’identité du responsable absent ou ambigu dans la liste des participants.'
      : 'Confirm the assignee missing from or ambiguous in the participant list.';
    return { ...item, assignees, reviewReason: item.reviewReason ?? reason };
  }

  private static words(text: string): string {
    // Match whole Unicode words, including hyphenated and apostrophized names.
    const normalized = text
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}’'-]+/gu, ' ')
      .trim();
    return ' ' + normalized + ' ';
  }

  private static deduplicate(
    items: ExtractionResult['items'],
  ): ExtractionResult['items'] {
    const unique = new Map<string, ExtractionResult['items'][number]>();
    for (const item of items) {
      const key = JSON.stringify([
        item.type,
        item.summary.toLowerCase().replace(/\s+/g, ' '),
        item.type === 'action' ? [...item.assignees].sort() : [],
        item.type === 'action' ? item.deadline : null,
      ]);
      const earlier = unique.get(key);
      unique.set(
        key,
        earlier
          ? {
              ...item,
              // Only explicit replacements may resolve earlier uncertainty.
              reviewReason: item.reviewReason ?? earlier.reviewReason,
              evidence: [
                ...new Set([...earlier.evidence, ...item.evidence]),
              ].sort((a, b) => a - b),
            }
          : item,
      );
    }
    if (unique.size > 100) throw new Error('Too many outcomes');
    return [...unique.values()];
  }
}
