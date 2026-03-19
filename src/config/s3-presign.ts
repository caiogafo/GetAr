import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const DEFAULT_TTL_SECONDS = 300; // 5 minutos

function envHasS3Creds(): boolean {
  return !!(
    process.env.AWS_ACCESS_KEY_ID &&
    process.env.AWS_SECRET_ACCESS_KEY &&
    process.env.AWS_BUCKET_NAME
  );
}

let cachedClient: S3Client | null = null;
function getS3ClientCached(): S3Client | null {
  if (!envHasS3Creds()) return null;
  if (cachedClient) return cachedClient;

  cachedClient = new S3Client({
    region: process.env.AWS_REGION || 'us-east-1',
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
    },
  });

  return cachedClient;
}

function extractS3KeyFromUrl(url: string): string | null {
  try {
    // Ex: https://bkt-crosoften-tech.s3.us-east-1.amazonaws.com/uploads/xxx.jpg
    // Ex: https://s3.us-east-1.amazonaws.com/bkt-crosoften-tech/uploads/xxx.jpg
    const u = new URL(url);
    const pathname = u.pathname || '';

    // Primeiro tenta achar o padrão uploads/<key>
    const idx = pathname.indexOf('/uploads/');
    if (idx >= 0) {
      return pathname.slice(idx + 1); // remove o '/' inicial => uploads/...
    }

    // fallback: se já estiver no formato /<key> e incluir "uploads"
    if (pathname.startsWith('/uploads/')) {
      return pathname.slice(1);
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Se a URL parecer ser de um objeto S3 em `uploads/*`, retorna um pre-signed URL (TTL).
 * Caso contrário, devolve a URL original.
 */
export async function presignIfS3Url(url: string): Promise<string> {
  if (!envHasS3Creds()) return url;
  if (!url || typeof url !== 'string') return url;

  // Se for URL local (ex.: http://localhost/uploads/...) não precisa presign.
  if (!url.startsWith('http')) return url;

  const key = extractS3KeyFromUrl(url);
  if (!key) return url;

  const bucket = process.env.AWS_BUCKET_NAME!;
  const client = getS3ClientCached();
  if (!client) return url;

  const ttlSeconds = Number(process.env.S3_PHOTO_URL_TTL_SECONDS || DEFAULT_TTL_SECONDS);

  try {
    const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
    return await getSignedUrl(client, cmd, { expiresIn: ttlSeconds });
  } catch {
    // Nunca quebre o endpoint por falha ao presignar; cai no link original.
    return url;
  }
}

