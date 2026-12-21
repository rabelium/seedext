import type { Message } from '@rabelium/cqrs';

export type RequestMessage<
  Request extends (...args: never[]) => Promise<unknown>,
> = Message<
  Parameters<Request> extends [] ? void : Parameters<Request>[0],
  Awaited<ReturnType<Request>>
>;
