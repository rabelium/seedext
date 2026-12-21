import { createContext } from 'react';
import type { IdentityOption } from '@/components/ui';

export const ItemContext = createContext<{
  path: string;
  userId: string;
  members: IdentityOption[];
}>({ path: '', userId: '', members: [] });
