import { Module, type DynamicModule } from '@nestjs/common';
import { DirectoryHandler } from './directory';
import { ApplicationHealthHandler } from './health';
import { MeetingsHandler } from './meetings';

@Module({
  providers: [ApplicationHealthHandler, DirectoryHandler, MeetingsHandler],
})
export class ApplicationModule {
  static register(domain: DynamicModule): DynamicModule {
    return { module: ApplicationModule, imports: [domain] };
  }
}
