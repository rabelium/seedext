import { CircleCheck, ListChecks } from 'lucide-react';

export const itemViews = [
  { value: 'action', label: 'Actions', icon: ListChecks },
  { value: 'decision', label: 'Decisions', icon: CircleCheck },
] as const;
