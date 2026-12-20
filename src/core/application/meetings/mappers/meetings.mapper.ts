import { meetingValidator } from '../validators';

export const meetingsMapper = meetingValidator
  .transform((meeting) => ({
    id: meeting.id,
    title: meeting.title,
    organizationName: meeting.organization.name,
    ownerName: meeting.owner.name,
    startedAt: meeting.startedAt.toISOString(),
    durationMinutes: meeting.durationMinutes,
    access: meeting.access,
  }))
  .array()
  .nullable();
