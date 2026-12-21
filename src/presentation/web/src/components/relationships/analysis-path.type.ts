import type { Relationship } from './relationship.type';

export type AnalysisPath = {
  kind: 'prerequisite' | 'dependent' | 'earlier' | 'later' | 'outcome';
  steps: Relationship['target'][];
};
