import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { acceptInvitationSchema, type AcceptInvitationInput } from './invitations.schemas.js';
import { InvitationsService } from './invitations.service.js';

@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Public()
  @Post(':token/accept')
  @HttpCode(HttpStatus.OK)
  accept(@Param('token') token: string, @Body({ schema: acceptInvitationSchema }) body: AcceptInvitationInput) {
    return this.invitations.accept(token, body.password, body.name);
  }
}
