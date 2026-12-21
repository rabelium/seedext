export class ItemChange {
  constructor(readonly status: 'ok' | 'invalid' | 'missing' | 'conflict') {}
}
