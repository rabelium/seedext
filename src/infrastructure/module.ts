import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { neo4jConfig, postgresqlConfig } from './configuration/index.js';
import { Databases } from './databases.js';

@Module({
  imports: [
    ConfigModule.forFeature(postgresqlConfig),
    ConfigModule.forFeature(neo4jConfig),
  ],
  providers: [Databases],
})
export class LayerModule {}
