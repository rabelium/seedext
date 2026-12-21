import type { meetingViews } from './meeting-views';

export type MeetingView = (typeof meetingViews)[number]['value'];
