import 'reflect-metadata';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { ApiModule } from '@seedext/api';
import {
  CodexWorkerModule,
  PersistenceModule,
  PersistenceService,
} from '@seedext/infrastructure';
import { serveWeb } from '@seedext/web';
import { AppModule } from './app.module';
import { bootstrapConfig } from './bootstrap.config';

async function main(): Promise<void> {
  // The CQRS module takes a synchronous transport, so load .env first.
  const configModule = await ConfigModule.forRoot();
  const command = process.argv[2];
  if (command === 'dev:codex') {
    const context = await NestFactory.createApplicationContext(
      CodexWorkerModule,
      { abortOnError: false },
    );
    context.enableShutdownHooks();
    return;
  }
  if (command?.startsWith('db:')) {
    const context = await NestFactory.createApplicationContext(
      PersistenceModule,
      {
        abortOnError: false,
      },
    );
    try {
      await context.get(PersistenceService).execute(command);
    } finally {
      await context.close();
    }
    return;
  }

  const { http, redis } = bootstrapConfig();
  const api = await ApiModule.start(AppModule.register(configModule, redis));
  try {
    api.get(AppModule).web = await serveWeb(http, await api.getUrl());
  } catch (error) {
    await api.close();
    throw error;
  }
}

main().catch((error) => {
  console.error(
    'Startup failed',
    error instanceof Error ? error.message : 'Unknown error',
  );
  process.exit(1);
});
