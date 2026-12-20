import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { graphConfig } from './configuration/index.js';
import { GraphService } from './graph.service.js';
import { InfrastructureHealthHandler } from './infrastructure-health.handler.js';
import { PersistenceModule, PersistenceService } from './persistence/index.js';

@Module({
  imports: [PersistenceModule, ConfigModule.forFeature(graphConfig)],
  providers: [GraphService, InfrastructureHealthHandler],
})
export class InfrastructureModule implements OnModuleInit {
  constructor(private readonly persistence: PersistenceService) {}

  async onModuleInit() {
    await this.persistence.bootstrap();
  }
}
