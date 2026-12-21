import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { extractionConfig, persistenceConfig } from '../configuration';
import * as entities from './entities';
import {
  ItemHandler,
  ExtractionCommandHandler,
  WorkspaceQueryHandler,
} from './handlers';
import { ItemService } from './services';
import { PersistenceService } from './persistence.service';

const configModule = ConfigModule.forFeature(persistenceConfig);

@Module({
  imports: [
    configModule,
    ConfigModule.forFeature(extractionConfig),
    TypeOrmModule.forRootAsync({
      imports: [configModule],
      inject: [persistenceConfig.KEY],
      useFactory: (
        config: ConfigType<typeof persistenceConfig>,
      ): TypeOrmModuleOptions => ({
        ...config.connection,
        entities: Object.values(entities),
        migrations: [join(import.meta.dirname, 'migrations/*.js')],
        synchronize: false,
        migrationsRun: false,
        logging: ['schema'],
      }),
    }),
  ],
  providers: [
    ItemService,
    PersistenceService,
    WorkspaceQueryHandler,
    ItemHandler,
    ExtractionCommandHandler,
  ],
  exports: [PersistenceService],
})
export class PersistenceModule {}
