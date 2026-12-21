import type { EntityManager } from 'typeorm';

export class DeadlineHelper {
  static readonly timeZone = 'Europe/Paris';

  // Let PostgreSQL resolve the same local minutes used by the extraction trigger.
  // Nonexistent times during the spring clock change cannot round-trip.
  static async resolve(
    db: EntityManager,
    deadlines: string[],
  ): Promise<Map<string, Date>> {
    if (!deadlines.length) return new Map();
    const rows = await db.query<{ local: string; instant: Date }[]>(
      `SELECT value AS local, value::timestamp AT TIME ZONE $2 AS instant
        FROM unnest($1::text[]) AS dates(value)
        WHERE (value::timestamp AT TIME ZONE $2) AT TIME ZONE $2 = value::timestamp`,
      [deadlines, this.timeZone],
    );
    return new Map(rows.map(({ local, instant }) => [local, instant]));
  }
}
