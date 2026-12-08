import { Module } from '@nestjs/common';
import { TenantProfileController } from './tenant-profile.controller.js';
import { TenantProfileService } from './tenant-profile.service.js';

@Module({
  controllers: [TenantProfileController],
  providers: [TenantProfileService],
})
export class TenantProfileModule {}
