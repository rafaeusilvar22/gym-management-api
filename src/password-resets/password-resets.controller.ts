import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { Public } from '../auth/public.decorator.js';
import { resetPasswordSchema, type ResetPasswordInput } from './password-resets.schemas.js';
import { PasswordResetsService } from './password-resets.service.js';

@Controller('password-resets')
export class PasswordResetsController {
  constructor(private readonly passwordResets: PasswordResetsService) {}

  @Public()
  @Get(':token')
  getInfo(@Param('token') token: string) {
    return this.passwordResets.getPublicInfo(token);
  }

  @Public()
  @Post(':token')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reset(@Param('token') token: string, @Body({ schema: resetPasswordSchema }) body: ResetPasswordInput): Promise<void> {
    await this.passwordResets.reset(token, body.password);
  }
}
