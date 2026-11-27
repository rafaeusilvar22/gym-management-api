import { Module } from '@nestjs/common';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { PlatformController } from './platform.controller.js';

@Module({
  imports: [InvitationsModule],
  controllers: [PlatformController],
})
export class PlatformModule {}
