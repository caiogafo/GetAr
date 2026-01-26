import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';
import { sign } from 'jsonwebtoken'; // Adicionado para gerar o Token de Login

// 1. Configuração do transportador de e-mail (Gmail)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: 'caiogafo@gmail.com', 
    pass: 'hkzevekwklwgpwex'          
  },
  tls: {
    rejectUnauthorized: false 
  }
});

// --- ROTA DE REGISTRO (Com suporte a Foto Local ou S3) ---
export const registerUser = async (req: Request, res: Response) => {
  const { 
    role, name, document, email, phone, altPhone, 
    cep, address, number, complement, neighborhood, city, state, 
    addressNickname, password 
  } = req.body;

  const file = req.file; // Pega o arquivo enviado

  try {
    // Verifica duplicidade
    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ email }, { document }] }
    });

    if (existingUser) {
      return res.status(400).json({ error: 'E-mail ou CPF/CNPJ já cadastrado.' });
    }

    // Criptografia e Token
    const hashedPassword = await bcrypt.hash(password, 10);
    const generatedToken = Math.floor(1000 + Math.random() * 9000).toString();

    // LÓGICA DA FOTO:
    // Se tiver 'location', é S3. Se não, usa 'filename' (Local).
    let photoPath = null;
    if (file) {
      photoPath = (file as any).location || file.filename;
    }

    // Criação no Banco
    const user = await prisma.user.create({
      data: {
        role, name, document, email, phone, altPhone,
        cep, address, number, complement, neighborhood, city, state,
        addressNickname,
        password: hashedPassword,
        photo: photoPath, // Salva o caminho correto
        verificationToken: generatedToken,
        isVerified: false
      }
    });

    // Envio do E-mail Real
    await transporter.sendMail({
      from: '"Get Air 🚀" <caiogafo@gmail.com>',
      to: email,
      subject: "Seu código de verificação Get Air",
      html: `<h3>Olá, ${name}!</h3><p>Seu código de ativação é: <b>${generatedToken}</b></p>`
    });

    return res.status(201).json({ 
      message: 'Usuário criado com sucesso. Verifique seu e-mail.',
      userId: user.id 
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao realizar cadastro.' });
  }
};

// --- ROTA DE LOGIN (Agora com Token JWT) ---
export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }

    // GERAÇÃO DO TOKEN (Isso faltava no seu código)
    const token = sign(
      { id: user.id, role: user.role }, 
      process.env.JWT_SECRET || 'segredo-padrao-dev', // Use uma chave segura no .env
      { expiresIn: '30d' }
    );

    return res.json({
      message: 'Login realizado com sucesso!',
      token, // Manda o token para o app salvar
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        photo: user.photo,
        role: user.role, 
        isVerified: user.isVerified
      }
    });
  } catch (error) {
    return res.status(500).json({ error: 'Erro ao realizar login.' });
  }
};

// --- ROTA DE VERIFICAÇÃO DE TOKEN ---
export const verifyToken = async (req: Request, res: Response) => {
  const { email, token } = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { email } });

    if (user?.verificationToken === token) {
      await prisma.user.update({
        where: { email },
        data: { 
          isVerified: true, 
          verificationToken: null // Limpa o token após o uso
        }
      });
      return res.status(200).json({ message: "E-mail validado com sucesso!" });
    }

    return res.status(400).json({ error: "Token inválido." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao validar token." });
  }
};

// --- ROTA DE ATUALIZAÇÃO DE SENHA FINAL ---
export const updatePassword = async (req: Request, res: Response) => {
  const { email, password } = req.body; // ATENÇÃO: Se vier do app logado, use userId em vez de email por segurança

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { email },
      data: { password: hashedPassword }
    });

    return res.status(200).json({ message: "Senha definida com sucesso!" });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar senha." });
  }
};

// --- PERFIL ---
export const getUserProfile = async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const user = await prisma.user.findUnique({
      where: { id },
    });

    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }

    // Ajuste da Foto: Se começa com http (S3), usa direto. Se não, coloca localhost (Local).
    let photoUrl = null;
    if (user.photo) {
        if (user.photo.startsWith('http')) {
            photoUrl = user.photo;
        } else {
            photoUrl = `http://localhost:3000/uploads/${user.photo}`;
        }
    }

    // Retorna os dados, removendo a senha
    const { password, verificationToken, ...userData } = user;

    return res.json({
      ...userData,
      photoUrl
    });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar perfil." });
  }
};

// --- ATUALIZAR PERFIL (Tela 11.1) ---
export const updateUserProfile = async (req: Request, res: Response) => {
  const { id } = req.params; 
  const { name, phone, email } = req.body; 
  const file = req.file; 

  try {
    const dataToUpdate: any = {};
    if (name) dataToUpdate.name = name;
    if (phone) dataToUpdate.phone = phone;
    if (email) dataToUpdate.email = email;
    
    // Lógica da foto (Local ou S3)
    if (file) {
        dataToUpdate.photo = (file as any).location || file.filename; 
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        photo: true,
        document: true
      }
    });

    return res.json({ message: "Perfil atualizado!", user: updatedUser });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar perfil." });
  }
};

// --- NOVO: SALVAR TOKEN DE DISPOSITIVO (Para Notificações) ---
export const updateDeviceToken = async (req: Request, res: Response) => {
    const { userId, token } = req.body;
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { deviceToken: token } // Certifique-se que criou esse campo no Prisma
      });
      return res.json({ message: "Token de notificação salvo." });
    } catch (error) {
      return res.status(500).json({ error: "Erro ao salvar token de dispositivo." });
    }
};