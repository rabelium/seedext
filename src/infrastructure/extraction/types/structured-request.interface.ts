export interface StructuredRequest {
  name: 'meeting_outcomes' | 'meeting_relationships';
  instructions: string;
  schema: object;
  context: string;
}
