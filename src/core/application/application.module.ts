import { Module } from '@nestjs/common';
import { ApplicationHealthHandler } from './application-health.handler.js';

@Module({ providers: [ApplicationHealthHandler] })
export class ApplicationModule {}
