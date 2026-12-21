import { createContext } from 'react';
import type { Destination } from './destination.type';
import type { Relationship } from './relationship.type';

export const RelationshipContext = createContext<{
  links: Relationship[];
  meetingId: string;
  path: string;
  open: (target: Destination, originItem?: string) => void;
  review: (link: Relationship, accept: boolean) => void;
  busy: boolean;
} | null>(null);
