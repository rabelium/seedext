export interface ItemFields {
  summary: string;
  deadline?: string | null;
  assignees?: string[];
  review: 'pending' | 'confirmed' | 'dismissed';
}
