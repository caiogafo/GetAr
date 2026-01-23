import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import nodemailer from 'nodemailer';

// 1. Configuração do transportador de e-mail (Gmail)
const transporter = nodemailer.createTransport({
  service: 'gmail',
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: 'caiogafo@gmail.com', // Certifique-se de que este é o e-mail que você usou para gerar a senha
    pass: 'hkzevekwklwgpwex'          
  },
  tls: {
    rejectUnauthorized: false // Isso ajuda a evitar bloqueios de certificados locais
  }
});

// --- ROTA DE REGISTRO (Com suporte a Foto) ---
export const registerUser = async (req: Request, res: Response) => {
  const { 
    role, name, document, email, phone, altPhone, 
    cep, address, number, complement, neighborhood, city, state, 
    addressNickname, password 
  } = req.body;

  // Pega o nome do arquivo da foto se o Multer processou
  const photoPath = req.file ? req.file.filename : null;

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

    // Criação no Banco
    const user = await prisma.user.create({
      data: {
        role, name, document, email, phone, altPhone,
        cep, address, number, complement, neighborhood, city, state,
        addressNickname,
        password: hashedPassword,
        photo: photoPath, // Salva o nome do arquivo da foto
        verificationToken: generatedToken,
        isVerified: false
      }
    });

    // Envio do E-mail Real
    await transporter.sendMail({
      from: '"Get Air 🚀" <seu-email@gmail.com>',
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

// --- ROTA DE LOGIN ---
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

    return res.json({
      message: 'Login realizado com sucesso!',
      user: {
        id: user.id,
        name: user.name,
        role: user.role, // "CLIENTE" ou "TECNICO"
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
  const { email, password } = req.body;

  try {
    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { email },
      data: { password: hashedPassword }
    });

    return res.status(200).json({ message: "Senha definida com sucesso! Cadastro finalizado." });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar senha final." });
  }
};

export const getUserProfile = async (req: Request, res: Response) => {
  const { id } = req.params;

  try {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        name: true,
        email: true,
        photo: true,
        role: true,
        phone: true,
        address: true,
        // Não selecionamos a 'password' por segurança!
      }
    });

    if (!user) {
      return res.status(404).json({ error: "Usuário não encontrado." });
    }

    // Montamos a URL completa da foto para o app conseguir exibir
    const profileData = {
      ...user,
      photoUrl: user.photo ? `http://localhost:3000/uploads/${user.photo}` : null
    };

    return res.json(profileData);
  } catch (error) {
    return res.status(500).json({ error: "Erro ao buscar perfil." });
  }
};

// Atualiza dados gerais do perfil (Nome, Telefone, Foto) - Tela 11.1
export const updateUserProfile = async (req: Request, res: Response) => {
  const { id } = req.params; // ID do usuário que vem na URL
  const { name, phone, email } = req.body; // Dados do formulário
  const file = req.file; // Nova foto (se houver)

  try {
    // Monta o objeto de atualização dinamicamente
    const dataToUpdate: any = {};
    if (name) dataToUpdate.name = name;
    if (phone) dataToUpdate.phone = phone;
    if (email) dataToUpdate.email = email; // (Opcional: geralmente email é sensível mudar)
    if (file) dataToUpdate.photo = file.filename; // Atualiza a foto se enviou uma nova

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

    return res.json({ message: "Perfil atualizado com sucesso!", user: updatedUser });
  } catch (error) {
    return res.status(500).json({ error: "Erro ao atualizar perfil." });
  }
};