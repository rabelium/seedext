import { Module } from '@nestjs/common';
import { PersistenceModule } from '../persistence';
import { EvaluationService } from './evaluation.service';

@Module({
  imports: [PersistenceModule],
  providers: [EvaluationService],
})
export class EvaluationModule {}
