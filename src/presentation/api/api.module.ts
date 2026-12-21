import { Module, type DynamicModule } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import {
  RelationshipsController,
  ItemsController,
  ExtractionController,
  HealthController,
  MeetingsController,
  OrganizationsController,
} from './controllers';

@Module({
  controllers: [
    RelationshipsController,
    ItemsController,
    ExtractionController,
    HealthController,
    MeetingsController,
    OrganizationsController,
  ],
})
export class ApiModule {
  static async start(root: DynamicModule): Promise<NestFastifyApplication> {
    const app = await NestFactory.create<NestFastifyApplication>(
      root,
      new FastifyAdapter({ bodyLimit: 16384 }),
      { abortOnError: false },
    );
    app.enableShutdownHooks();
    // The Start gateway is the only public listener.
    await app.listen(0, '127.0.0.1');
    return app;
  }
}
