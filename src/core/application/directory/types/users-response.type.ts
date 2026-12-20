import type { z } from 'zod';
import type { usersMapper } from '../mappers';

export type UsersResponse = z.infer<typeof usersMapper>;
