import { meetingValidator } from '../validators';

export const meetingsMapper = meetingValidator
  .transform((meeting) => ({
    id: meeting.id,
    title: meeting.title,
    organizationName: meeting.organization.name,
    ownerName: meeting.owner.name,
    startedAt: meeting.startedAt.toISOString(),
    durationMinutes: meeting.durationMinutes,
    actionCount: meeting.actionCount,
    decisionCount: meeting.decisionCount,
    isExtracting: meeting.isExtracting,
    access: meeting.access,
  }))
  .array()
  .nullable();
