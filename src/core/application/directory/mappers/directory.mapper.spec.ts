import type { Organization, User } from '@seedext/domain';
import { organizationsMapper } from './organizations.mapper';
import { usersMapper } from './users.mapper';

const organization = { id: 'org-1', name: 'Example' } satisfies Organization;
const user = {
  id: 'u-1',
  name: 'Owner',
  organizationId: organization.id,
} satisfies User;

it('projects directory entries without exposing private fields', () => {
  expect(
    organizationsMapper.parse([{ ...organization, sector: 'Private' }]),
  ).toStrictEqual([{ id: 'org-1', name: 'Example' }]);
  expect(
    usersMapper.parse([{ ...user, email: 'private@example.test' }]),
  ).toStrictEqual([{ id: 'u-1', name: 'Owner' }]);
  expect(
    organizationsMapper.safeParse([{ ...organization, name: null }]).success,
  ).toBe(false);
  expect(usersMapper.safeParse([{ ...user, organizationId: '' }]).success).toBe(
    false,
  );
});
