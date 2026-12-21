import { itemValidator } from '../validators';

export const itemMapper = itemValidator.transform(
  ({
    data: {
      evidence,
      reviewReason,
      history,
      recipients,
      work,
      assignees,
      deadline,
      ...item
    },
  }) => ({
    ...item,
    ...(item.type === 'action' ? { assignees, deadline } : {}),
    ...(item.type === 'action' && work
      ? { work: evidence ? work : { ...work, blockers: [], proposal: null } }
      : {}),
    ...(evidence ? { evidence, reviewReason } : {}),
    ...(item.canReview && history
      ? {
          history: history.map(({ before, after, ...entry }) => ({
            ...entry,
            before: {
              summary: before.summary,
              review: before.review,
              ...(item.type === 'action' ? before : {}),
            },
            after: {
              summary: after.summary,
              review: after.review,
              ...(item.type === 'action' ? after : {}),
            },
          })),
        }
      : {}),
    ...(item.canShare && recipients ? { recipients } : {}),
  }),
);
