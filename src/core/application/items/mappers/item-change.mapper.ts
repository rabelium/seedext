import { itemChangeValidator } from '../validators';

export const itemChangeMapper = itemChangeValidator.transform(
  ({ status }) => status,
);
