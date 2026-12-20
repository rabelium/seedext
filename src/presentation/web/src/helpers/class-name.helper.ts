import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export class ClassNameHelper {
  static cn(this: void, ...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
  }
}
