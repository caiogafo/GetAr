import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { SupportService } from './support.service';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - SUPORTE')
@Controller('mobile')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('faq')
  @ApiOperation({
    summary: 'Listar perguntas frequentes',
    description: 'Conteúdo estático ou vindo do banco para a tela de FAQ do app.',
  })
  async getFAQs() {
    return this.supportService.getMobileFAQs();
  }

  @Get('contact-info')
  @ApiOperation({
    summary: 'E-mail, telefone e link WhatsApp para a tela Fale Conosco',
    description: 'Dados de contato oficiais da Get Air para exibição no app.',
  })
  async getContactInfo() {
    return this.supportService.getContactInfo();
  }

  @Post('contact')
  @ApiOperation({
    summary: 'Enviar mensagem de contato (Fale Conosco) – não exige autenticação',
    description: 'Abre chamado ou envia e-mail interno conforme `createSupportTicket`. Público.',
  })
  async createTicket(@Body() body: any) {
    return this.supportService.createSupportTicket(body);
  }

  @Get('legal')
  @ApiOperation({
    summary: 'Termos e Privacidade',
    description: 'Query `type=privacy` para política de privacidade; omitir para termos de uso.',
  })
  @ApiQuery({ name: 'type', required: false, description: 'Use "privacy" para política ou deixe vazio para termos' })
  async getLegal(@Query('type') type?: string) {
    return this.supportService.getLegalText(type);
  }
}