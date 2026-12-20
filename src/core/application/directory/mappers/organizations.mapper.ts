import { organizationValidator } from '../validators';

export const organizationsMapper = organizationValidator
  .transform(({ id, name }) => ({ id, name }))
  .array();
