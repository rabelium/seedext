import type { Organization, User } from '../entities';
import type { MeetingFixture } from './meeting-fixture.interface';

export interface Fixtures {
  organizations: Omit<Organization, 'createdAt' | 'updatedAt'>[];
  users: Omit<User, 'createdAt' | 'updatedAt'>[];
  meetings: MeetingFixture[];
}
