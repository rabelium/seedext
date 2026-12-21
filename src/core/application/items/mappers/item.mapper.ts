import { itemValidator } from '../validators';

export const itemMapper = itemValidator.transform(
  ({
    data: { evidence, reviewReason, history, recipients, work, ...item },
  }) => ({
    ...item,
    ...(item.type === 'action' && work
      ? { work: evidence ? work : { ...work, blockers: [], proposal: null } }
      : {}),
    ...(evidence ? { evidence, reviewReason } : {}),
    ...(item.canReview && history ? { history } : {}),
    ...(item.canShare && recipients ? { recipients } : {}),
  }),
);
