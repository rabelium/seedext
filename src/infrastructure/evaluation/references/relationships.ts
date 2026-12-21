import type { EvaluationSnapshot } from '../types';
import type { outcomes } from './outcomes';

// A null source represents an observation by the meeting itself.
export const relationships: [
  string,
  EvaluationSnapshot['links'][number]['kind'],
  keyof typeof outcomes | null,
  keyof typeof outcomes,
  number,
][] = [
  ['m-002', 'UPDATES', null, 'questionnaire', 2],
  ['m-002', 'BLOCKS', 'rouen', 'leMans', 22],
  ['m-002', 'UPDATES', null, 'workshopReport', 17],
  ['m-003', 'UPDATES', null, 'workshopReport', 16],
  ['m-003', 'SUPERSEDES', 'singleReport', 'twoLots', 3],
  ['m-003', 'RESULTS_FROM', 'revisedSchedule', 'singleReport', 7],
  ['m-008', 'UPDATES', null, 'releaseSchedule', 6],
  ['m-011', 'BLOCKS', 'demoData', 'demo', 20],
  ['m-012', 'BLOCKS', 'fileList', 'reassignment', 15],
];
