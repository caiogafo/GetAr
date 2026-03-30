import { Controller, Post, Body, Patch, Get, Param, UseInterceptors, UploadedFile, BadRequestException, UseGuards, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { multerOptions } from '../config/multer';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody, ApiBearerAuth } from '@nestjs/swagger';
import {
  LoginDto,
  VerifyTokenDto,
  ForgotPasswordDto,
  VerifyPasswordResetDto,
  ResetPasswordDto,
  UpdatePasswordDto,
  UpdateProfileDto,
  SocialLoginDto,
  BiometricRegisterDto,
  BiometricLoginDto,
} from '../common/dto/auth.dto';
import { JwtAuthGuard } from './jwt.guard';
import { Request } from 'express';

@ApiTags('📱 MOBILE - AUTH')
@Controller('mobile')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Get('ping')
  @ApiOperation({
    summary: 'Teste de conectividade – confirma que está falando com o backend GetAir',
    description:
      'Endpoint público (sem JWT). Útil para health checks, Ngrok e verificar se a API responde. Retorna `ok`, mensagem e a rota de login.',
  })
  ping() {
    return { ok: true, message: 'GetAir API', loginPath: 'POST /mobile/login' };
  }

  @Post('register')
  @ApiOperation({
    summary: 'Registrar novo usuário',
    description:
      'Aceita `application/json` ou `multipart/form-data` com campo opcional `photo` (foto de perfil). Cria o usuário e envia e-mail com código de verificação (4 dígitos). Validação de campos conforme DTO do serviço.',
  })
  @ApiConsumes('application/json', 'multipart/form-data')
  @UseInterceptors(FileInterceptor('photo', multerOptions))
  async register(@Body() body: any, @UploadedFile() file?: Express.Multer.File) {
    return this.authService.register(body, file);
  }

  @Post('login')
  @ApiOperation({
    summary: 'Login do usuário',
    description:
      'Autenticação por e-mail e senha. Em sucesso retorna JWT (`access_token`) e dados do usuário. Conta não verificada pode receber erro específico conforme regra de negócio.',
  })
  @ApiBody({ type: LoginDto })
  async login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post('verify-token')
  @ApiOperation({
    summary: 'Verificar validade do token (cadastro)',
    description:
      'Confirma o código de 4 dígitos enviado por e-mail após o cadastro. Ativa a conta quando o token é válido.',
  })
  @ApiBody({ type: VerifyTokenDto })
  async verifyToken(@Body() body: VerifyTokenDto) {
    return this.authService.verifyToken(body);
  }

  @Post('resend-verification')
  @ApiOperation({
    summary: 'Reenviar código de verificação (gera novo token)',
    description: 'Reenvia o e-mail de verificação para o endereço informado. Exige `email` no body.',
  })
  @ApiBody({ type: ForgotPasswordDto })
  async resendVerificationToken(@Body() body: ForgotPasswordDto) {
    const email = body?.email;
    if (email == null || (typeof email === 'string' && !email.trim())) {
      throw new BadRequestException('E-mail é obrigatório.');
    }
    return this.authService.resendVerificationToken(email);
  }

  @Post('forgot-password')
  @ApiOperation({
    summary: 'Solicitar código de recuperação (enviar e-mail)',
    description:
      'Inicia o fluxo de esqueci a senha: envia e-mail com token/código para redefinição. Use antes de `forgot-password/verify` e `forgot-password/reset`.',
  })
  @ApiBody({ type: ForgotPasswordDto })
  async requestPasswordReset(@Body() body: ForgotPasswordDto) {
    return this.authService.requestPasswordReset(body.email);
  }

  @Post('forgot-password/resend')
  @ApiOperation({
    summary: 'Reenviar código (cooldown 60s)',
    description: 'Reenvia o código de recuperação. Respeita intervalo mínimo de 60 segundos entre envios.',
  })
  @ApiBody({ type: ForgotPasswordDto })
  async resendPasswordResetToken(@Body() body: ForgotPasswordDto) {
    return this.authService.resendPasswordResetToken(body.email);
  }

  @Post('forgot-password/verify')
  @ApiOperation({
    summary: 'Validar token antes de definir nova senha',
    description: 'Valida e-mail + token recebidos por e-mail. Confirme antes de chamar `POST /mobile/forgot-password/reset`.',
  })
  @ApiBody({ type: VerifyPasswordResetDto })
  async verifyPasswordResetToken(@Body() body: VerifyPasswordResetDto) {
    return this.authService.verifyPasswordResetToken(body.email, body.token);
  }

  @Post('forgot-password/reset')
  @ApiOperation({
    summary: 'Definir nova senha (e-mail + token + newPassword)',
    description: 'Conclui a recuperação: define `newPassword` após token válido. Body conforme `ResetPasswordDto`.',
  })
  @ApiBody({ type: ResetPasswordDto })
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.email, body.token, body.newPassword);
  }

  @Patch('update-password')
  @ApiOperation({
    summary: 'Atualizar senha do usuário (fluxo interno)',
    description: 'Atualização de senha por fluxo interno/legado (sem JWT no guard). Preferir rotas protegidas com JWT quando aplicável.',
  })
  @ApiBody({ type: UpdatePasswordDto })
  async updatePassword(@Body() body: UpdatePasswordDto) {
    return this.authService.updatePassword(body);
  }

  @Patch('profile/:id/password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Alterar senha via perfil — alias para /change-password (requer senha atual)',
    description: 'Mesma regra que `PATCH /mobile/change-password`: JWT obrigatório, `currentPassword` e `newPassword`.',
  })
  async changePasswordByProfile(
    @Body() body: { currentPassword: string; newPassword: string },
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    return this.authService.changePassword(userId, body.currentPassword, body.newPassword);
  }

  @Patch('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Alterar senha via perfil (requer senha atual)',
    description: 'Usuário autenticado altera a senha informando a senha atual. Protegido por `JwtAuthGuard`.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['currentPassword', 'newPassword'],
      properties: {
        currentPassword: { type: 'string', example: 'senhaAtual123' },
        newPassword: { type: 'string', example: 'novaSenha456' },
      },
    },
  })
  async changePassword(
    @Body() body: { currentPassword: string; newPassword: string },
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id;
    return this.authService.changePassword(userId, body.currentPassword, body.newPassword);
  }

  @Get('profile/:id')
  @ApiOperation({
    summary: 'Buscar perfil do usuário',
    description: 'Retorna dados públicos/perfil do usuário pelo `id`. Pode ser usado sem JWT conforme implementação do serviço.',
  })
  async getProfile(@Param('id') id: string) {
    return this.authService.getUserProfile(id);
  }

  // ─── LOGIN SOCIAL ───────────────────────────────────────────────────────────

  @Post('login/social')
  @ApiOperation({
    summary: 'Login via Google, Facebook ou Apple',
    description:
      'Recebe o ID do provedor social e o e-mail. Cria conta automaticamente se não existir, ou vincula à conta existente pelo e-mail.',
  })
  @ApiBody({ type: SocialLoginDto })
  async loginWithSocial(@Body() body: SocialLoginDto) {
    return this.authService.loginWithSocial(body);
  }

  // ─── BIOMETRIA ───────────────────────────────────────────────────────────────

  @Post('biometric/register')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Registrar chave biométrica do dispositivo',
    description: 'Salva a chave pública gerada pelo módulo de biometria do celular. Requer JWT.',
  })
  @ApiBody({ type: BiometricRegisterDto })
  async registerBiometric(@Body() body: BiometricRegisterDto, @Req() req: Request) {
    const userId = (req as any).user?.id ?? body.userId;
    return this.authService.registerBiometric(userId, body.biometricKey);
  }

  @Post('biometric/login')
  @ApiOperation({
    summary: 'Login via biometria (digital/face)',
    description: 'Valida a chave biométrica do dispositivo e retorna o JWT.',
  })
  @ApiBody({ type: BiometricLoginDto })
  async loginWithBiometric(@Body() body: BiometricLoginDto) {
    return this.authService.loginWithBiometric(body.userId, body.biometricKey);
  }

  // ─── PERFIL ──────────────────────────────────────────────────────────────────

  @Patch('profile/:id')
  @ApiOperation({
    summary: 'Atualizar perfil do usuário',
    description:
      'Multipart com campo opcional `photo` para atualizar avatar. Demais campos conforme `UpdateProfileDto`. Atualiza o usuário identificado por `:id`.',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo', multerOptions))
  @ApiBody({ type: UpdateProfileDto })
  async updateProfile(@Param('id') id: string, @Body() body: UpdateProfileDto, @UploadedFile() file: Express.Multer.File) {
    return this.authService.updateUserProfile(id, body, file);
  }
}