export interface OutcomeReference {
  meeting: string;
  type: 'action' | 'decision';
  subject: RegExp;
  turns: number[];
  assignees?: string[];
  deadline?: string | null;
  review?: boolean;
}
