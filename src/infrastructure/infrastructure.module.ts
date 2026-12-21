import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  ExtractionWorkerService,
  RelationshipDetectionService,
  RetrievalService,
  OpenAiExtractorService,
  TranscriptExtractor,
} from './extraction';
import { extractionConfig, graphConfig } from './configuration';
import { GraphService, GraphProjectorService } from './graph';
import { InfrastructureHealthHandler, RelationshipHandler } from './handlers';
import { PersistenceModule, PersistenceService } from './persistence';

@Module({
  imports: [
    PersistenceModule,
    ConfigModule.forFeature(graphConfig),
    ConfigModule.forFeature(extractionConfig),
  ],
  providers: [
    RelationshipHandler,
    GraphService,
    GraphProjectorService,
    InfrastructureHealthHandler,
    ExtractionWorkerService,
    RelationshipDetectionService,
    RetrievalService,
    { provide: TranscriptExtractor, useClass: OpenAiExtractorService },
  ],
})
export class InfrastructureModule implements OnModuleInit {
  constructor(private readonly persistence: PersistenceService) {}

  async onModuleInit(): Promise<void> {
    await this.persistence.bootstrap();
  }
}
