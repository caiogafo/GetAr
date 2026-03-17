import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';

/**
 * Guard para rotas do painel admin.
 * Deve ser usado junto com JwtAuthGuard (que já preenche request.user).
 * Só permite acesso se request.user.role === 'ADMIN'.
 * Usuários do app (CLIENTE, TECNICO) recebem 403 Forbidden.
 */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user as { id: string; role: string } | undefined;

    if (!user) {
      throw new ForbiddenException('Autenticação obrigatória.');
    }

    if (user.role !== 'ADMIN') {
      throw new ForbiddenException('Acesso restrito a administradores.');
    }

    return true;
  }
}
