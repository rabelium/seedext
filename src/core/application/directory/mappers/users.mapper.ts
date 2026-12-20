import { userValidator } from '../validators';

export const usersMapper = userValidator
  .transform(({ id, name }) => ({ id, name }))
  .array();
