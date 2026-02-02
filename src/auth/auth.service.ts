import { Injectable, BadRequestException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';

@Injectable()
export class AuthService {
  private transporter: nodemailer.Transporter;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService
  ) {
    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: 'caiogafo@gmail.com',
        pass: 'hkzevekwklwgpwex',
      },
      tls: { rejectUnauthorized: false },
    });
  }

  // --- REGISTRO ---
  async register(data: any, file?: Express.Multer.File) {
    const { email, document, password, ...rest } = data;

    const existingUser = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { document }] },
    });

    if (existingUser) {
      throw new BadRequestException('E-mail ou CPF/CNPJ já cadastrado.');
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const generatedToken = Math.floor(1000 + Math.random() * 9000).toString();

    let photoPath = null;
    if (file) {
      photoPath = (file as any).location || file.filename;
    }

    const user = await this.prisma.user.create({
      data: {
        ...rest,
        email,
        document,
        password: hashedPassword,
        photo: photoPath,
        verificationToken: generatedToken,
        isVerified: false,
      },
    });

    try {
      await this.transporter.sendMail({
        from: '"Get Air 🚀" <caiogafo@gmail.com>',
        to: email,
        subject: 'Seu código de verificação Get Air',
        html: `<h3>Olá, ${data.name}!</h3><p>Seu código de ativação é: <b>${generatedToken}</b></p>`,
      });
    } catch (error) {
      console.error('Erro ao enviar email:', error);
    }

    return {
      message: 'Usuário criado com sucesso. Verifique seu e-mail.',
      userId: user.id,
    };
  }

  // --- LOGIN ---
  async login(data: any) {
    const { email, password } = data;

    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) throw new UnauthorizedException('E-mail ou senha incorretos.');

    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) throw new UnauthorizedException('E-mail ou senha incorretos.');

    const token = this.jwtService.sign({ id: user.id, role: user.role });

    return {
      message: 'Login realizado com sucesso!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        photo: user.photo,
        role: user.role,
        isVerified: user.isVerified,
      },
    };
  }

  // --- VERIFICAR TOKEN ---
  async verifyToken(data: any) {
    const { email, token } = data;
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user?.verificationToken === token) {
      await this.prisma.user.update({
        where: { email },
        data: { isVerified: true, verificationToken: null },
      });
      return { message: 'E-mail validado com sucesso!' };
    }

    throw new BadRequestException('Token inválido.');
  }

  // --- ATUALIZAR SENHA ---
  async updatePassword(data: any) {
    const { email, password } = data;
    const hashedPassword = await bcrypt.hash(password, 10);

    await this.prisma.user.update({
      where: { email },
      data: { password: hashedPassword },
    });

    return { message: 'Senha definida com sucesso!' };
  }

  // --- PERFIL (igual para cliente e técnico – mesmo User) ---
  async getUserProfile(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });

    if (!user) throw new NotFoundException('Usuário não encontrado.');

    let photoUrl = null;
    if (user.photo) {
      if (user.photo.startsWith('http')) {
        photoUrl = user.photo;
      } else {
        photoUrl = `http://localhost:3000/uploads/${user.photo}`;
      }
    }

    const { password, verificationToken, ...userData } = user;

    // Tag "Pessoa Juridica" / "Pessoa Física" (tela Meu perfil)
    const profileType =
      (user as any).cnpj || (user as any).companyType
        ? 'Pessoa Juridica'
        : 'Pessoa Física';

    // CPF/CNPJ formatado para exibição (000.000.000-00)
    const doc = (user as any).document?.replace(/\D/g, '') ?? '';
    const documentFormatted =
      doc.length === 11
        ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : doc.length === 14
          ? doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
          : (user as any).document;

    // Data de nascimento formatada (DD/MM/YY) se vier em ISO
    let birthDateFormatted = (user as any).birthDate;
    if (birthDateFormatted && /^\d{4}-\d{2}-\d{2}$/.test(birthDateFormatted)) {
      const [y, m, d] = birthDateFormatted.split('-');
      birthDateFormatted = `${d}/${m}/${y.slice(2)}`;
    }

    return {
      ...userData,
      photoUrl,
      profileType,
      documentFormatted,
      birthDateFormatted,
    };
  }

  // --- ATUALIZAR PERFIL ---
  async updateUserProfile(id: string, data: any, file?: Express.Multer.File) {
    const dataToUpdate: any = {};
    if (data.name) dataToUpdate.name = data.name;
    if (data.phone) dataToUpdate.phone = data.phone;
    if (data.email) dataToUpdate.email = data.email;

    if (file) {
      dataToUpdate.photo = (file as any).location || file.filename;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: { id: true, name: true, email: true, phone: true, photo: true, document: true },
    });

    return { message: 'Perfil atualizado!', user: updatedUser };
  }
}