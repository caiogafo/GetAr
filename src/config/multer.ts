import multer from 'multer';
import path from 'path';
import crypto from 'crypto';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/'); // Pasta onde as fotos serão salvas
  },
  filename: (req, file, cb) => {
    // Gera um nome único (hash + extensão) para evitar arquivos com nomes iguais
    const hash = crypto.randomBytes(10).toString('hex');
    const fileName = `${hash}-${file.originalname}`;
    cb(null, fileName);
  }
});

export const upload = multer({ storage });