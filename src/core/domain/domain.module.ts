import { Module, type DynamicModule, type Type } from '@nestjs/common';
import {
  ListOrganizationsUseCase,
  ListUsersUseCase,
  type DirectoryQueries,
} from './directory';
import { DomainHealthUseCase, type HealthQueries } from './health';
import {
  GetTranscriptUseCase,
  ListMeetingsUseCase,
  type MeetingQueries,
} from './meetings';

@Module({})
export class DomainModule {
  static register<
    Queries extends DirectoryQueries & MeetingQueries & HealthQueries,
  >(adapter: Type<Queries>): DynamicModule {
    const useCases = [
      ListOrganizationsUseCase,
      ListUsersUseCase,
      ListMeetingsUseCase,
      GetTranscriptUseCase,
      DomainHealthUseCase,
    ];
    const providers = useCases.map((UseCase) => ({
      provide: UseCase,
      inject: [adapter],
      useFactory: (queries: Queries) => new UseCase(queries),
    }));
    return {
      module: DomainModule,
      providers: [adapter, ...providers],
      exports: useCases,
    };
  }
}
