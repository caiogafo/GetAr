import { ExceptionFilter, Catch, ArgumentsHost, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { MulterError } from 'multer';

/** Converte erros de upload (Multer + fileFilter) em 400 com mensagem clara para o app. */
@Catch(MulterError, Error)
export class MulterExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();

    if (exception instanceof MulterError) {
      const message =
        exception.code === 'LIMIT_FILE_SIZE'
          ? 'Arquivo muito grande. Máximo 5MB por foto.'
          : exception.code === 'LIMIT_FILE_COUNT'
            ? 'Máximo de 10 fotos permitido.'
            : exception.code === 'LIMIT_UNEXPECTED_FILE'
              ? 'Campo de arquivo inválido. Use o campo "photos" (múltiplas fotos) ou "file" (um arquivo), conforme o endpoint.'
              : `Upload inválido: ${exception.message}`;
      res.status(HttpStatus.BAD_REQUEST).json({
        statusCode: 400,
        message,
        error: 'Bad Request',
      });
      return;
    }

    if (exception instanceof Error && exception.message.startsWith('Invalid file type')) {
      const received = exception.message.replace('Invalid file type:', '').trim();
      const detail = received ? ` Recebido: ${received}.` : '';
      res.status(HttpStatus.BAD_REQUEST).json({
        statusCode: 400,
        message: `Tipo de arquivo não permitido.${detail} Use: JPEG, PNG, WebP, GIF ou PDF.`,
        error: 'Bad Request',
      });
      return;
    }

    // Erros de S3 (rede, credenciais, bucket) — evita travar e devolve mensagem clara
    if (exception instanceof Error && (exception.message?.includes('S3') || exception.name === 'CredentialsProviderError' || exception.message?.includes('bucket'))) {
      res.status(HttpStatus.BAD_GATEWAY).json({
        statusCode: 502,
        message: 'Falha ao enviar arquivo para o storage. Tente novamente.',
        error: 'Bad Gateway',
      });
      return;
    }

    throw exception;
  }
}
