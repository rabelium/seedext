import type { HealthQueries } from '../ports';

export class DomainHealthUseCase {
  constructor(private readonly queries: HealthQueries) {}

  execute(): Promise<boolean> {
    return this.queries.checkHealth();
  }
}
