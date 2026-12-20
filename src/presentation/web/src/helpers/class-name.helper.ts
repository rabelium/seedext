import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export class ClassNameHelper {
  static cn(this: void, ...inputs: ClassValue[]): string {
    return twMerge(clsx(inputs));
  }
}
