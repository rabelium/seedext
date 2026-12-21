import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { codexConfig } from './configuration';
import {
  CodexExtractorService,
  ExtractionWorkerService,
  RelationshipDetectionService,
  TranscriptExtractor,
} from './extraction';
import { PersistenceModule } from './persistence';

// Local development only. No HTTP listener or graph projector runs on the host.
@Module({
  imports: [PersistenceModule, ConfigModule.forFeature(codexConfig)],
  providers: [
    ExtractionWorkerService,
    RelationshipDetectionService,
    { provide: TranscriptExtractor, useClass: CodexExtractorService },
  ],
})
export class CodexWorkerModule {}
