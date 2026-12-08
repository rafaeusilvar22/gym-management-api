import { Module } from '@nestjs/common';
import { InvitationsModule } from '../invitations/invitations.module.js';
import { MembershipsController } from './memberships.controller.js';
import { MembershipsService } from './memberships.service.js';
import { TrainersService } from './trainers.service.js';

@Module({
  imports: [InvitationsModule],
  controllers: [MembershipsController],
  providers: [MembershipsService, TrainersService],
})
export class MembershipsModule {}
