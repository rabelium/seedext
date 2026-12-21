import { createHash } from 'node:crypto';
import type { ExtractionInput, ExtractionResult } from '../types';
import { extractionResultValidator } from '../validators';

export class ExtractionHelper {
  static fingerprint(turns: ExtractionInput['turns']): string {
    const source = turns.map(({ position, speaker, startMs, endMs, text }) => [
      position,
      speaker,
      startMs,
      endMs,
      text,
    ]);
    return createHash('sha256').update(JSON.stringify(source)).digest('hex');
  }

  static validate(input: ExtractionInput, output: unknown): ExtractionResult {
    const result = extractionResultValidator.parse(output);
    const positions = new Set(input.turns.map((turn) => turn.position));
    for (const item of result.items) {
      if (item.evidence.some((position) => !positions.has(position))) {
        throw new Error('Invalid transcript reference');
      }
    }
    return result;
  }
}
