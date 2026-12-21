export interface ItemFields {
  summary: string;
  timing: string | null;
  condition: string | null;
  assignees: string[];
  review: 'pending' | 'confirmed' | 'dismissed';
}
