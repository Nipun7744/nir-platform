import { Module } from '@nestjs/common';
import { InnovationsService } from './innovations.service';
import { InnovationsController } from './innovations.controller';
import { SettingsModule } from '../settings/settings.module';
import { SubmissionExportService } from './submission-export.service';

@Module({
  imports: [SettingsModule],
  controllers: [InnovationsController],
  providers: [InnovationsService, SubmissionExportService],
  exports: [InnovationsService],
})
export class InnovationsModule {}
