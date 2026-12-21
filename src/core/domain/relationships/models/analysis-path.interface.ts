import type { RelationshipRecord } from './relationship-record.interface';

export interface AnalysisPath {
  kind: 'prerequisite' | 'dependent' | 'earlier' | 'later' | 'outcome';
  steps: RelationshipRecord['target'][];
}
