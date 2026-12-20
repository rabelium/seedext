import { Module, type OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { graphConfig } from './configuration';
import { GraphService } from './graph';
import { InfrastructureHealthHandler } from './handlers';
import { PersistenceModule, PersistenceService } from './persistence';

@Module({
  imports: [PersistenceModule, ConfigModule.forFeature(graphConfig)],
  providers: [GraphService, InfrastructureHealthHandler],
})
export class InfrastructureModule implements OnModuleInit {
  constructor(private readonly persistence: PersistenceService) {}

  async onModuleInit(): Promise<void> {
    await this.persistence.bootstrap();
  }
}
