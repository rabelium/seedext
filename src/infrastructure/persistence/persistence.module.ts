import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, type ConfigType } from '@nestjs/config';
import { TypeOrmModule, type TypeOrmModuleOptions } from '@nestjs/typeorm';
import { persistenceConfig } from '../configuration';
import * as entities from './entities';
import { WorkspaceQueryHandler } from './handlers';
import { PersistenceService } from './persistence.service';

const configModule = ConfigModule.forFeature(persistenceConfig);

@Module({
  imports: [
    configModule,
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
  providers: [PersistenceService, WorkspaceQueryHandler],
  exports: [PersistenceService],
})
export class PersistenceModule {}
