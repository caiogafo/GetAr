import { Controller, Post, Body, Patch, Get, Param, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';
import {
  LoginDto,
  VerifyTokenDto,
  ForgotPasswordDto,
  VerifyPasswordResetDto,
  ResetPasswordDto,
  UpdatePasswordDto,
  UpdateProfileDto,
} from '../common/dto/auth.dto';

@ApiTags('📱 MOBILE - AUTH')
@Controller('mobile')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Registrar novo usuário' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo'))
  async register(@Body() body: any, @UploadedFile() file: Express.Multer.File) {
    return this.authService.register(body, file);
  }

  @Post('login')
  @ApiOperation({ summary: 'Login do usuário' })
  @ApiBody({ type: LoginDto })
  async login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post('verify-token')
  @ApiOperation({ summary: 'Verificar validade do token (cadastro)' })
  @ApiBody({ type: VerifyTokenDto })
  async verifyToken(@Body() body: VerifyTokenDto) {
    return this.authService.verifyToken(body);
  }

  @Post('resend-verification')
  @ApiOperation({ summary: 'Reenviar código de verificação (gera novo token)' })
  @ApiBody({ type: ForgotPasswordDto })
  async resendVerificationToken(@Body() body: ForgotPasswordDto) {
    return this.authService.resendVerificationToken(body.email);
  }

  @Post('forgot-password')
  @ApiOperation({ summary: 'Solicitar código de recuperação (enviar e-mail)' })
  @ApiBody({ type: ForgotPasswordDto })
  async requestPasswordReset(@Body() body: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(body.email);
  }

  @Post('forgot-password/resend')
  @ApiOperation({ summary: 'Reenviar código (cooldown 60s)' })
  @ApiBody({ type: ForgotPasswordDto })
  async resendPasswordResetToken(@Body() body: ForgotPasswordDto) {
    return this.authService.resendPasswordResetToken(body.email);
  }

  @Post('forgot-password/verify')
  @ApiOperation({ summary: 'Validar token antes de definir nova senha' })
  @ApiBody({ type: VerifyPasswordResetDto })
  async verifyPasswordResetToken(@Body() body: VerifyPasswordResetDto) {
    return this.authService.verifyPasswordResetToken(body.email, body.token);
  }

  @Post('forgot-password/reset')
  @ApiOperation({ summary: 'Definir nova senha (e-mail + token + newPassword)' })
  @ApiBody({ type: ResetPasswordDto })
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.email, body.token, body.newPassword);
  }

  @Patch('update-password')
  @ApiOperation({ summary: 'Atualizar senha do usuário (fluxo interno)' })
  @ApiBody({ type: UpdatePasswordDto })
  async updatePassword(@Body() body: UpdatePasswordDto) {
    return this.authService.updatePassword(body);
  }

  @Get('profile/:id')
  @ApiOperation({ summary: 'Buscar perfil do usuário' })
  async getProfile(@Param('id') id: string) {
    return this.authService.getUserProfile(id);
  }

  @Patch('profile/:id')
  @ApiOperation({ summary: 'Atualizar perfil do usuário' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo'))
  @ApiBody({ type: UpdateProfileDto })
  async updateProfile(@Param('id') id: string, @Body() body: UpdateProfileDto, @UploadedFile() file: Express.Multer.File) {
    return this.authService.updateUserProfile(id, body, file);
  }
}