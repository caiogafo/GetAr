import { Controller, Post, UseInterceptors, UploadedFile, BadRequestException, Req, UseFilters, HttpCode, HttpStatus } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { Request } from 'express';
import { multerOptions } from '../config/multer';
import { MulterExceptionFilter } from '../common/filters/multer-exception.filter';
import { toPublicUploadUrl } from '../common/url.util';

/** Arquivo do Multer pode vir do S3 (location) ou disco (filename). */
interface MulterFileWithLocation extends Express.Multer.File {
  location?: string;
}

/**
 * Contrato: docs/UPLOAD_FOTOS_ANDROID.md
 * POST /mobile/upload — multipart, campo "file", resposta { "url": "https://..." }.
 */
@ApiTags('📱 MOBILE - UPLOAD')
@Controller('mobile')
export class UploadController {
  @Post('upload')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Enviar uma foto',
    description: 'Multipart com campo "file". Um arquivo por request. Resposta: { "url": "https://..." }. Ver UPLOAD_FOTOS_ANDROID.md.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary', description: 'Campo "file". Máx. 5MB. JPEG, PNG, GIF, PDF.' },
      },
    },
  })
  @UseFilters(MulterExceptionFilter)
  @UseInterceptors(FileInterceptor('file', multerOptions))
  upload(@Req() req: Request, @UploadedFile() file: MulterFileWithLocation): { url: string } {
    if (!file) {
      throw new BadRequestException('Nenhum arquivo enviado. Use o campo "file" no multipart.');
    }
    // S3 (multer-s3) preenche file.location com a URL pública
    const url = (file as MulterFileWithLocation).location || toPublicUploadUrl(file.filename, req) || '';
    return { url };
  }
}
