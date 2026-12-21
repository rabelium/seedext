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
  ChangeActionStatusUseCase,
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
import {
  AnalyzeRelationshipsUseCase,
  ListRelationshipsUseCase,
  ReviewRelationshipUseCase,
  type RelationshipPort,
} from './relationships';

@Module({})
export class DomainModule {
  static register<
    Ports extends DirectoryQueries &
      MeetingQueries &
      HealthQueries &
      ExtractionPort &
      RelationshipPort &
      ItemPort,
  >(adapter: Type<Ports>): DynamicModule {
    const useCases = [
      AnalyzeRelationshipsUseCase,
      ListRelationshipsUseCase,
      ReviewRelationshipUseCase,
      ListOrganizationsUseCase,
      ListUsersUseCase,
      ListMeetingsUseCase,
      GetTranscriptUseCase,
      GetItemUseCase,
      ListSharedItemsUseCase,
      ChangeActionStatusUseCase,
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
