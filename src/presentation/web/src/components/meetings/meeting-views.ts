import { FileText } from 'lucide-react';
import { itemViews } from '@/components/items';

export const meetingViews = [
  { value: 'transcript', label: 'Transcript', icon: FileText },
  ...itemViews,
] as const;
