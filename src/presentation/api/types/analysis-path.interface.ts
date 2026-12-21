import type { Relationship } from './relationship.interface';

export interface AnalysisPath {
  kind: 'prerequisite' | 'dependent' | 'earlier' | 'later' | 'outcome';
  steps: Relationship['target'][];
}
