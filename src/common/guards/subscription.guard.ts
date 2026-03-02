import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma.service';

export const REQUIRE_PLAN = 'require_plan';

/**
 * Marca uma rota como exigindo assinatura ativa.
 * @param plans Lista de nomes de planos aceitos (ex: ['GetAr Business', 'GetAr Premium']).
 *              Se vazio, qualquer plano ativo é aceito.
 */
export const RequirePlan = (...plans: string[]) => SetMetadata(REQUIRE_PLAN, plans);

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPlans = this.reflector.get<string[]>(REQUIRE_PLAN, context.getHandler());

    // Rota sem @RequirePlan — libera
    if (!requiredPlans) return true;

    const request = context.switchToHttp().getRequest();
    const userId: string | undefined = request.user?.id;

    if (!userId) {
      throw new ForbiddenException('Autenticação necessária para acessar este recurso.');
    }

    const sub = await this.prisma.userSubscription.findUnique({
      where: { userId },
      include: { plan: true },
    });

    // Sem assinatura
    if (!sub) {
      throw new ForbiddenException(
        'Esta funcionalidade requer uma assinatura ativa. Acesse "Planos" para assinar.',
      );
    }

    // Assinatura expirada ou cancelada
    const now = new Date();
    const isExpired = sub.endDate && sub.endDate < now;
    if (sub.status !== 'Ativo' || isExpired) {
      throw new ForbiddenException(
        'Sua assinatura está inativa ou expirada. Renove seu plano para continuar.',
      );
    }

    // Verifica se o plano atual está na lista de planos exigidos
    if (requiredPlans.length > 0) {
      const planName = sub.plan?.name ?? '';
      const hasRequiredPlan = requiredPlans.some((p) =>
        planName.toLowerCase().includes(p.toLowerCase()),
      );

      if (!hasRequiredPlan) {
        throw new ForbiddenException(
          `Esta funcionalidade requer um dos seguintes planos: ${requiredPlans.join(', ')}. Seu plano atual é "${planName}".`,
        );
      }
    }

    // Injeta a assinatura no request para uso nos controllers se necessário
    request.subscription = sub;

    return true;
  }
}
