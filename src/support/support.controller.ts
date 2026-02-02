import { Controller, Get, Post, Body, Query } from '@nestjs/common';
import { SupportService } from './support.service';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';

@ApiTags('📱 MOBILE - SUPORTE')
@Controller('mobile')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('faq')
  @ApiOperation({ summary: 'Listar perguntas frequentes' })
  async getFAQs() {
    return this.supportService.getMobileFAQs();
  }

  @Post('contact')
  @ApiOperation({ summary: 'Enviar ticket de suporte' })
  async createTicket(@Body() body: any) {
    return this.supportService.createSupportTicket(body);
  }

  @Get('legal')
  @ApiOperation({ summary: 'Termos e Privacidade' })
  @ApiQuery({ name: 'type', required: false, description: 'Use "privacy" para política ou deixe vazio para termos' })
  async getLegal(@Query('type') type?: string) {
    return this.supportService.getLegalText(type);
  }
}