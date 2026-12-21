export class ItemChange {
  constructor(
    readonly status: 'ok' | 'blocked' | 'invalid' | 'missing' | 'conflict',
  ) {}
}
