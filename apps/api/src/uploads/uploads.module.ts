import { Module } from '@nestjs/common';
import { MediaController } from './media.controller';
import { StorageService } from './storage.service';
import { UploadsController } from './uploads.controller';

@Module({
  controllers: [UploadsController, MediaController],
  providers: [StorageService],
  exports: [StorageService],
})
export class UploadsModule {}
