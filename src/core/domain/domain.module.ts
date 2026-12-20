import { Module } from '@nestjs/common';
import { DomainHealthHandler } from './domain-health.handler.js';

@Module({ providers: [DomainHealthHandler] })
export class DomainModule {}
