import type { Message } from '@rabelium/cqrs';

export type QueryMessage<Query extends (...args: never[]) => Promise<unknown>> =
  Message<
    Parameters<Query> extends [] ? void : Parameters<Query>[0],
    Awaited<ReturnType<Query>>
  >;
