import { Request } from 'express';

function normalizeBase(base: string): string {
  return base.replace(/\/+$/, '');
}

export function getPublicBaseUrl(req?: Request): string {
  const envBase = process.env.PUBLIC_BASE_URL?.trim();
  if (envBase) return normalizeBase(envBase);

  const xfProtoRaw = req?.headers?.['x-forwarded-proto'];
  const xfProto = Array.isArray(xfProtoRaw) ? xfProtoRaw[0] : xfProtoRaw;
  const protocol = (xfProto || req?.protocol || 'http').toString().split(',')[0].trim();
  const host = req?.get?.('host') || 'localhost:3000';
  return `${protocol}://${host}`;
}

export function toPublicUploadUrl(urlOrFilename?: string | null, req?: Request): string | null {
  if (!urlOrFilename) return null;
  if (/^https?:\/\//i.test(urlOrFilename)) return urlOrFilename;

  const base = getPublicBaseUrl(req);
  const value = urlOrFilename.trim();
  if (value.startsWith('/uploads/')) return `${base}${value}`;
  if (value.startsWith('uploads/')) return `${base}/${value}`;
  return `${base}/uploads/${value}`;
}
