import { Module, type DynamicModule } from '@nestjs/common';
import { DirectoryHandler } from './directory';
import { ExtractionHandler } from './extraction';
import { ApplicationHealthHandler } from './health';
import { ItemsHandler } from './items';
import { MeetingsHandler } from './meetings';
import { RelationshipsHandler } from './relationships';

@Module({
  providers: [
    RelationshipsHandler,
    ItemsHandler,
    ExtractionHandler,
    ApplicationHealthHandler,
    DirectoryHandler,
    MeetingsHandler,
  ],
})
export class ApplicationModule {
  static register(domain: DynamicModule): DynamicModule {
    return { module: ApplicationModule, imports: [domain] };
  }
}
