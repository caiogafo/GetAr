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
