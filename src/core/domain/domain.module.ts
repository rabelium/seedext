import { Module, type DynamicModule, type Type } from '@nestjs/common';
import {
  ListOrganizationsUseCase,
  ListUsersUseCase,
  type DirectoryQueries,
} from './directory';
import {
  GetExtractionUseCase,
  RetryExtractionUseCase,
  type ExtractionPort,
} from './extraction';
import {
  GetItemUseCase,
  ListSharedItemsUseCase,
  CorrectItemUseCase,
  ShareItemUseCase,
  type ItemPort,
} from './items';
import { DomainHealthUseCase, type HealthQueries } from './health';
import {
  GetTranscriptUseCase,
  ListMeetingsUseCase,
  type MeetingQueries,
} from './meetings';

@Module({})
export class DomainModule {
  static register<
    Ports extends DirectoryQueries &
      MeetingQueries &
      HealthQueries &
      ExtractionPort &
      ItemPort,
  >(adapter: Type<Ports>): DynamicModule {
    const useCases = [
      ListOrganizationsUseCase,
      ListUsersUseCase,
      ListMeetingsUseCase,
      GetTranscriptUseCase,
      GetItemUseCase,
      ListSharedItemsUseCase,
      CorrectItemUseCase,
      ShareItemUseCase,
      GetExtractionUseCase,
      RetryExtractionUseCase,
      DomainHealthUseCase,
    ];
    const providers = useCases.map((UseCase) => ({
      provide: UseCase,
      inject: [adapter],
      useFactory: (ports: Ports) => new UseCase(ports),
    }));
    return {
      module: DomainModule,
      providers: [adapter, ...providers],
      exports: useCases,
    };
  }
}
