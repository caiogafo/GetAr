import { Controller, Post, Body, Patch, Get, Param, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthService } from './auth.service';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { diskStorage } from 'multer'; // Usado se for upload local

@ApiTags('📱 MOBILE - AUTH')
@Controller('mobile')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Registrar novo usuário' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo')) // Configuração básica do multer
  async register(@Body() body: any, @UploadedFile() file: Express.Multer.File) {
    return this.authService.register(body, file);
  }

  @Post('login')
  @ApiOperation({ summary: 'Login do usuário' })
  async login(@Body() body: any) {
    return this.authService.login(body);
  }

  @Post('verify-token')
  @ApiOperation({ summary: 'Verificar validade do token' })
  async verifyToken(@Body() body: any) {
    return this.authService.verifyToken(body);
  }

  @Patch('update-password')
  @ApiOperation({ summary: 'Atualizar senha do usuário' })
  async updatePassword(@Body() body: any) {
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
  async updateProfile(@Param('id') id: string, @Body() body: any, @UploadedFile() file: Express.Multer.File) {
    return this.authService.updateUserProfile(id, body, file);
  }
}