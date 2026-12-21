import { Injectable } from '@nestjs/common';
import { CommandHandler, QueryHandler } from '@rabelium/cqrs';
import {
  GetExtractionUseCase,
  RetryExtractionUseCase,
  type ExtractionRequest,
} from '@seedext/domain';
import { extractionMapper } from '../mappers';
import type { ExtractionResponse } from '../types';

@Injectable()
export class ExtractionHandler {
  constructor(
    private readonly getExtraction: GetExtractionUseCase,
    private readonly retryExtraction: RetryExtractionUseCase,
  ) {}

  @QueryHandler('extraction.get.v1')
  async get(input: ExtractionRequest): Promise<ExtractionResponse> {
    return extractionMapper.parse(await this.getExtraction.execute(input));
  }

  @CommandHandler('extraction.retry.v1')
  async retry(input: ExtractionRequest): Promise<ExtractionResponse> {
    return extractionMapper.parse(await this.retryExtraction.execute(input));
  }
}
