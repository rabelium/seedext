export type Destination = {
  id: string;
  view: 'action' | 'decision' | 'transcript';
  itemId?: string;
  turn?: number;
};
