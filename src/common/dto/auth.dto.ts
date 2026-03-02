import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoginDto {
  @ApiProperty({ example: 'usuario@email.com' })
  email: string;

  @ApiProperty({ example: 'senha123' })
  password: string;
}

export class VerifyTokenDto {
  @ApiProperty({ example: 'usuario@email.com' })
  email: string;

  @ApiProperty({ example: '1234', description: 'Token de verificação do cadastro' })
  token: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'usuario@email.com', description: 'E-mail para envio do código de recuperação' })
  email: string;
}

export class VerifyPasswordResetDto {
  @ApiProperty({ example: 'usuario@email.com' })
  email: string;

  @ApiProperty({ example: '3829', description: 'Token de 4 dígitos recebido por e-mail' })
  token: string;
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'usuario@email.com' })
  email: string;

  @ApiProperty({ example: '3829', description: 'Token de 4 dígitos' })
  token: string;

  @ApiProperty({ example: 'novaSenha123', description: 'Nova senha' })
  newPassword: string;
}

export class UpdatePasswordDto {
  @ApiProperty({ example: 'usuario@email.com' })
  email: string;

  @ApiProperty({ example: 'novaSenha123' })
  password: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Nome do Usuário' })
  name?: string;

  @ApiPropertyOptional({ example: '(00) 00000-0000' })
  phone?: string;

  @ApiPropertyOptional({ example: 'email@exemplo.com' })
  email?: string;
}

export class SocialLoginDto {
  @ApiProperty({
    example: 'google',
    description: 'Provedor do login social',
    enum: ['google', 'facebook', 'apple'],
  })
  provider: 'google' | 'facebook' | 'apple';

  @ApiProperty({
    example: '117890123456789012345',
    description: 'ID único retornado pelo provedor (sub, uid, etc.)',
  })
  socialId: string;

  @ApiProperty({ example: 'usuario@gmail.com', description: 'E-mail retornado pelo provedor' })
  email: string;

  @ApiPropertyOptional({ example: 'João Silva', description: 'Nome retornado pelo provedor' })
  name?: string;

  @ApiPropertyOptional({ example: 'https://...', description: 'URL da foto de perfil do provedor' })
  photo?: string;

  @ApiPropertyOptional({
    example: 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'Token de identidade do provedor (para verificação opcional no backend)',
  })
  idToken?: string;
}

export class BiometricRegisterDto {
  @ApiProperty({ description: 'ID do usuário já autenticado' })
  userId: string;

  @ApiProperty({
    example: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...',
    description: 'Chave pública do dispositivo gerada pelo módulo de biometria (Base64)',
  })
  biometricKey: string;
}

export class BiometricLoginDto {
  @ApiProperty({ description: 'ID do usuário' })
  userId: string;

  @ApiProperty({
    example: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...',
    description: 'Chave pública do dispositivo (deve bater com a registrada)',
  })
  biometricKey: string;
}
