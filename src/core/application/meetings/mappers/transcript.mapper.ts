import { transcriptValidator } from '../validators';

export const transcriptMapper = transcriptValidator
  .transform(({ turns }) => turns)
  .nullable();
