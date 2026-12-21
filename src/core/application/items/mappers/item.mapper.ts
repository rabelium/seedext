import { itemValidator } from '../validators';

export const itemMapper = itemValidator.transform(
  ({ data: { evidence, reviewReason, history, recipients, ...item } }) => ({
    ...item,
    ...(evidence ? { evidence, reviewReason } : {}),
    ...(item.canReview && history ? { history } : {}),
    ...(item.canShare && recipients ? { recipients } : {}),
  }),
);
