import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTechnicianDto {
  @ApiProperty({ example: 'Marina Silva' })
  name: string;

  @ApiProperty({ example: '000.000.000-00' })
  document: string;

  @ApiProperty({ example: 'mail@email.com' })
  email: string;

  @ApiProperty({ example: '(00) 00000-0000' })
  phone: string;

  @ApiProperty({ example: 'senha123' })
  password: string;

  @ApiProperty({ example: '00000-000' })
  cep: string;

  @ApiProperty({ example: 'Rua Exemplo' })
  address: string;

  @ApiProperty({ example: '100' })
  number: string;

  @ApiProperty({ example: 'Centro' })
  neighborhood: string;

  @ApiProperty({ example: 'São Paulo' })
  city: string;

  @ApiProperty({ example: 'SP' })
  state: string;

  @ApiPropertyOptional({ example: 'Sala 1' })
  complement?: string;

  @ApiPropertyOptional({ example: 'Empresa LTDA' })
  companyName?: string;

  @ApiPropertyOptional({ example: '00.000.000/0001-00' })
  cnpj?: string;

  @ApiPropertyOptional({ example: '1990-01-15' })
  birthDate?: string;
}

export class UpdateTechnicianDto {
  @ApiPropertyOptional()
  name?: string;

  @ApiPropertyOptional()
  document?: string;

  @ApiPropertyOptional()
  email?: string;

  @ApiPropertyOptional()
  phone?: string;

  @ApiPropertyOptional()
  cep?: string;

  @ApiPropertyOptional()
  address?: string;

  @ApiPropertyOptional()
  number?: string;

  @ApiPropertyOptional()
  complement?: string;

  @ApiPropertyOptional()
  neighborhood?: string;

  @ApiPropertyOptional()
  city?: string;

  @ApiPropertyOptional()
  state?: string;

  @ApiPropertyOptional({ description: 'Ativo/Desativado (toggle)' })
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Nova senha (opcional)' })
  password?: string;
}

export class RejectTechnicianDto {
  @ApiProperty({ example: 'Documentos ilegíveis', description: 'Motivo da reprovação' })
  reason: string;
}

export class PmocAppointmentItemDto {
  @ApiProperty({ description: 'ID do técnico' })
  technicianId: string;

  @ApiProperty({ example: '2025-03-15T09:00:00.000Z', description: 'Data/hora do agendamento (ISO)' })
  scheduledAt: string;

  @ApiPropertyOptional({ example: 60 })
  durationMinutes?: number;
}

export class CreatePmocAppointmentsDto {
  @ApiProperty({ type: [PmocAppointmentItemDto] })
  appointments: PmocAppointmentItemDto[];
}

export class UpdatePmocAppointmentDto {
  @ApiPropertyOptional({ example: '2025-03-20T14:00:00.000Z' })
  scheduledAt?: string;

  @ApiPropertyOptional({ example: 60 })
  durationMinutes?: number;

  @ApiPropertyOptional({ example: 'Finalizado' })
  status?: string;

  @ApiPropertyOptional({ example: 'Equipamento em bom estado' })
  observation?: string;

  @ApiPropertyOptional({ example: 5 })
  rating?: number;
}

// ========== Tipos de Serviço (Tabela GetAR – Serviço Imediato) ==========

export class CreateServiceTypeDto {
  @ApiProperty({ example: 'Higienização Simples' })
  name: string;

  @ApiProperty({ example: 150, description: 'Valor base em R$' })
  basePrice: number;

  @ApiPropertyOptional({ example: 60, description: 'Tempo estimado em minutos' })
  estimatedMinutes?: number;
}

export class UpdateServiceTypeDto {
  @ApiPropertyOptional({ example: 'Higienização Simples' })
  name?: string;

  @ApiPropertyOptional({ example: 150, description: 'Valor base em R$' })
  basePrice?: number;

  @ApiPropertyOptional({ example: 60, description: 'Tempo estimado em minutos' })
  estimatedMinutes?: number;

  @ApiPropertyOptional({ example: true, description: 'Ativo = aparece no app' })
  isActive?: boolean;
}
