/**
 * Config de upload: AWS S3 (quando credenciais presentes) ou disco local como fallback.
 * S3 evita travamentos por timeout configurado e tratamento de erro.
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const LIMIT_MB = 5;
const allowedMimes = [
  'image/jpeg',
  'image/pjpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/x-png',
  'image/*',
  'application/pdf',
  'application/octet-stream',
];

const fileFilter = (_req: any, file: any, cb: (e: Error | null, accept?: boolean) => void) => {
  const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
  // Aceita qualquer image/* (Android pode enviar image/* ou image/jpg sem subtipo exato)
  if (allowedMimes.includes(mime) || mime.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error(`Tipo de arquivo não permitido: ${mime || '(vazio)'}. Envie uma imagem (jpeg, png, webp, etc).`));
  }
};

/** Verifica se temos credenciais AWS para usar S3 */
function useS3(): boolean {
  return !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_BUCKET_NAME
  );
}

/** Storage em disco (fallback quando S3 não está configurado) */
const uploadsDir = path.resolve(__dirname, '..', '..', 'uploads');
try {
  fs.mkdirSync(uploadsDir, { recursive: true });
} catch (e) {
  console.warn('[multer] Pasta uploads:', (e as Error).message);
}

const diskStorage = multer.diskStorage({
  destination: (_req: any, _file: any, cb: (e: Error | null, p?: string) => void) => {
    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
    } catch (e) {
      return cb(e as Error, '');
    }
    cb(null, uploadsDir);
  },
  filename: (_req: any, file: any, cb: (e: Error | null, n?: string) => void) => {
    crypto.randomBytes(16, (err, hash) => {
      if (err) return cb(err, '');
      const ext = (file.originalname || 'file').split('.').pop() || '';
      const name = `${hash.toString('hex')}${ext ? '.' + ext : ''}`;
      cb(null, name);
    });
  },
});

/** Opções comuns (limite e fileFilter) */
const commonOptions = {
  limits: { fileSize: LIMIT_MB * 1024 * 1024 },
  fileFilter,
};

/** Storage S3 (multer-s3 com @aws-sdk/client-s3) — evita travamento com timeout */
function createS3Storage() {
  const multerS3 = require('multer-s3');
  const { S3Client } = require('@aws-sdk/client-s3');
  const region = process.env.AWS_REGION || 'us-east-1';
  const bucket = process.env.AWS_BUCKET_NAME!;

  const s3 = new S3Client({
    region,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });

  return multerS3({
    s3,
    bucket,
    contentType: (req: any, file: any, cb: (e: Error | null, t?: string) => void) => {
      cb(null, file.mimetype || 'application/octet-stream');
    },
    key: (_req: any, file: any, cb: (e: Error | null, key?: string) => void) => {
      crypto.randomBytes(16, (err: Error | null, hash: Buffer) => {
        if (err) return cb(err, undefined);
        const ext = (file.originalname || '').split('.').pop() || '';
        const key = `uploads/${hash.toString('hex')}${ext ? '.' + ext : ''}`;
        cb(null, key);
      });
    },
  });
}

const storage = useS3() ? createS3Storage() : diskStorage;

/** Opções para FileInterceptor — POST /mobile/upload (1 arquivo, 5MB). */
export const multerOptions = {
  storage,
  ...commonOptions,
};

/** Opções para FilesInterceptor — até 10 fotos, 5MB cada (ex.: POST /mobile/services/request). */
export const multerOptionsMultiple = {
  storage,
  ...commonOptions,
};

export const upload = multer(multerOptions);

/** Indica se o upload atual está usando S3 (para montar URL na resposta). */
export function isS3Upload(): boolean {
  return useS3();
}
