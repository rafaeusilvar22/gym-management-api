import { Module } from '@nestjs/common';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { ModalitiesModule } from '../modalities/modalities.module.js';
import { PasswordResetsModule } from '../password-resets/password-resets.module.js';
import { PlatformController } from './platform.controller.js';

@Module({
  imports: [InvitationsModule, PasswordResetsModule, ModalitiesModule],
  controllers: [PlatformController],
})
export class PlatformModule {}
