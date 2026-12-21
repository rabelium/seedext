import type { RelationshipInput, RelationshipContext } from '../types';

export class RelationshipContextHelper {
  private static readonly maxBytes = 65_536;
  private static readonly maxHistoryBytes = 24_576;
  private static readonly maxTurnBytes = 32_768;

  static prepare({
    meeting,
    items: candidates,
    turns,
  }: RelationshipInput): RelationshipContext {
    const current = candidates.filter((item) => item.meetingId === meeting.id);
    const earlier = candidates.filter((item) => item.meetingId !== meeting.id);
    const selected = this.selectTurns(turns, current, earlier);
    const positions = new Set(selected.map(([position]) => position));
    const items = [...current];
    const payload = {
      language: meeting.languages[0] ?? 'fr',
      title: meeting.title,
      startedAt: meeting.startedAt,
      items: current.map((item, index) => [
        index + 1,
        item.type,
        item.summary,
        item.assignees,
        item.evidence,
      ]),
      turns: selected,
      history: [] as {
        title: string;
        startedAt: Date;
        items: [number, string, string, string[]][];
      }[],
    };
    // Size the actual encoded payload including meeting headings and delimiters.
    // The empty history array already accounts for the two brackets.
    const available =
      this.maxBytes - Buffer.byteLength(JSON.stringify(payload));
    if (available < 0) throw new Error('Relationship context exceeds budget');
    let remaining = Math.min(this.maxHistoryBytes - 2, available);
    const groups = new Map<string, (typeof payload.history)[number]>();
    for (const item of earlier) {
      const group = groups.get(item.meetingId);
      const entry: [number, string, string, string[]] = [
        items.length + 1,
        item.type,
        item.summary,
        item.assignees,
      ];
      const next = {
        title: item.title,
        startedAt: item.startedAt,
        items: [entry],
      };
      const cost =
        Buffer.byteLength(JSON.stringify(group ? entry : next)) +
        (group || payload.history.length ? 1 : 0);
      if (cost > remaining) continue;
      remaining -= cost;
      items.push(item);
      if (group) group.items.push(entry);
      else {
        groups.set(item.meetingId, next);
        payload.history.push(next);
      }
    }
    return { meeting, payload: JSON.stringify(payload), positions, items };
  }

  private static selectTurns(
    turns: RelationshipInput['turns'],
    current: RelationshipInput['items'],
    history: RelationshipInput['items'],
  ): [number, string, string][] {
    const speech = turns.map(
      ({ position, speaker, text }): [number, string, string] => [
        position,
        speaker,
        text,
      ],
    );
    if (Buffer.byteLength(JSON.stringify(speech)) <= this.maxTurnBytes)
      return speech;
    // Keep passages around extracted evidence. Also look for reports about
    // earlier actions, which may have no corresponding item in this meeting.
    const nearby = new Set(
      current.flatMap((item) =>
        item.evidence.flatMap((n) => [n - 2, n - 1, n, n + 1, n + 2]),
      ),
    );
    const terms = new Set(
      history
        .filter((item) => item.type === 'action')
        .flatMap((item) => this.terms(item.summary)),
    );
    const reports = new Set<number>();
    for (const [n, , text] of speech) {
      const matches = new Set(
        this.terms(text).filter((word) => terms.has(word)),
      );
      if (matches.size >= 2)
        for (const pos of [n - 1, n, n + 1]) reports.add(pos);
    }
    const selected = speech.filter(([n]) => nearby.has(n));
    let remaining =
      this.maxTurnBytes - Buffer.byteLength(JSON.stringify(selected));
    if (remaining < 0) throw new Error('Relationship evidence exceeds budget');
    for (const turn of speech) {
      if (nearby.has(turn[0]) || !reports.has(turn[0])) continue;
      const size = Buffer.byteLength(JSON.stringify(turn)) + 1;
      if (size > remaining) continue;
      selected.push(turn);
      remaining -= size;
    }
    return selected.sort(([a], [b]) => a - b);
  }

  private static terms(text: string): string[] {
    return text.toLowerCase().match(/\p{L}{5,}/gu) ?? [];
  }
}
