import { Injectable, BadRequestException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ProfileService } from '../profile/profile.service';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';

@Injectable()
export class AuthService {
  private transporter: nodemailer.Transporter;

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private profileService: ProfileService,
  ) {
    const emailUser = process.env.EMAIL_USER || 'caiogafo@gmail.com';
    const emailPass = process.env.EMAIL_PASS || 'hkzevekwklwgpwex';

    this.transporter = nodemailer.createTransport({
      service: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: emailUser,
        pass: emailPass,
      },
      tls: { rejectUnauthorized: false },
    });

    // Verificar conexão ao inicializar
    this.transporter.verify((error, success) => {
      if (error) {
        console.error('❌ Erro na configuração do email:', error);
        console.error('📧 Verifique as credenciais do Gmail em .env (EMAIL_USER e EMAIL_PASS)');
      } else {
        console.log('✅ Serviço de email configurado com sucesso!');
      }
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

    const role = (rest.role || 'CLIENTE').toUpperCase();
    await this.prisma.profile.create({
      data: {
        userId: user.id,
        role: role === 'TECNICO' ? 'TECNICO' : 'CLIENTE',
        isDefault: true,
        name: user.name,
        document: user.document,
        birthDate: (rest.birthDate as string) ?? null,
        photo: photoPath,
        cep: (rest.cep as string) ?? user.cep,
        address: (rest.address as string) ?? user.address,
        number: (rest.number as string) ?? user.number,
        complement: (rest.complement as string) ?? null,
        neighborhood: (rest.neighborhood as string) ?? user.neighborhood,
        city: (rest.city as string) ?? user.city,
        state: (rest.state as string) ?? user.state,
        addressNickname: (rest.addressNickname as string) ?? null,
        companyName: (rest.companyName as string) ?? null,
        tradingName: (rest.tradingName as string) ?? null,
        cnpj: (rest.cnpj as string) ?? null,
        companyType: (rest.companyType as string) ?? null,
        legalRepName: (rest.legalRepName as string) ?? null,
        legalRepCpf: (rest.legalRepCpf as string) ?? null,
        category: (rest.category as string) ?? null,
        workDescription: (rest.workDescription as string) ?? null,
      },
    });

    try {
      const emailUser = process.env.EMAIL_USER || 'caiogafo@gmail.com';
      const emailInfo = await this.transporter.sendMail({
        from: `"Get Air 🚀" <${emailUser}>`,
        to: email,
        subject: 'Seu código de verificação Get Air',
        html: `<h3>Olá, ${data.name}!</h3><p>Seu código de ativação é: <b>${generatedToken}</b></p>`,
      });
      console.log('✅ Email de verificação enviado:', emailInfo.messageId);
      console.log('📧 Token gerado:', generatedToken, 'para:', email);
    } catch (error: any) {
      console.error('❌ Erro ao enviar email de verificação:');
      console.error('   Mensagem:', error.message);
      console.error('   Código:', error.code);
      console.error('   Response:', error.response);
      throw new BadRequestException(
        'Não foi possível enviar o e-mail de verificação. Verifique o endereço e tente "Reenviar código" em alguns segundos.',
      );
    }

    const res: any = {
      message: 'Usuário criado com sucesso. Verifique seu e-mail (e a pasta Spam).',
      userId: user.id,
    };
    // Em desenvolvimento: devolve o token para testar mesmo se o e-mail não chegar
    if (process.env.NODE_ENV !== 'production') {
      res.devVerificationToken = generatedToken;
    }
    return res;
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

  /** Token universal de teste – só aceito quando NODE_ENV !== 'production' */
  private readonly DEV_VERIFICATION_TOKEN = '1234';

  // --- VERIFICAR TOKEN ---
  async verifyToken(data: any) {
    const { email, token } = data;
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new BadRequestException('Token inválido.');
    }

    const tokenValido =
      user.verificationToken === token ||
      (process.env.NODE_ENV !== 'production' && token === this.DEV_VERIFICATION_TOKEN);

    if (tokenValido) {
      await this.prisma.user.update({
        where: { email },
        data: { isVerified: true, verificationToken: null },
      });
      return { message: 'E-mail validado com sucesso!' };
    }

    throw new BadRequestException('Token inválido.');
  }

  // --- REENVIAR TOKEN DE VERIFICAÇÃO ---
  async resendVerificationToken(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });

    if (!user) {
      // Não revelar se o e-mail existe ou não (segurança)
      return { message: 'Se o e-mail estiver cadastrado, você receberá um código de verificação.' };
    }

    if (user.isVerified) {
      throw new BadRequestException('Este e-mail já está verificado.');
    }

    // Gerar novo token
    const newToken = Math.floor(1000 + Math.random() * 9000).toString();

    // Atualizar token no banco
    await this.prisma.user.update({
      where: { email: user.email },
      data: { verificationToken: newToken },
    });

    // Enviar email com novo token
    try {
      const emailUser = process.env.EMAIL_USER || 'caiogafo@gmail.com';
      const emailInfo = await this.transporter.sendMail({
        from: `"Get Air 🚀" <${emailUser}>`,
        to: user.email,
        subject: 'Seu código de verificação Get Air',
        html: `<h3>Olá, ${user.name}!</h3><p>Seu novo código de ativação é: <b>${newToken}</b></p>`,
      });
      console.log('✅ Email de verificação reenviado:', emailInfo.messageId);
      console.log('📧 Novo token gerado:', newToken, 'para:', user.email);
    } catch (error: any) {
      console.error('❌ Erro ao reenviar email de verificação:');
      console.error('   Mensagem:', error.message);
      console.error('   Código:', error.code);
      console.error('   Response:', error.response);
      throw new BadRequestException(`Não foi possível enviar o e-mail: ${error.message}`);
    }

    const res: any = { message: 'Se o e-mail estiver cadastrado, você receberá um código de verificação.' };
    if (process.env.NODE_ENV !== 'production') {
      res.devVerificationToken = newToken;
    }
    return res;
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

  // --- PERFIL: suporta id = profileId (perfil específico) ou userId (perfil ativo) ---
  async getUserProfile(id: string) {
    const profile = await this.profileService.getById(id);
    if (profile) {
      const user = await this.prisma.user.findUnique({ where: { id: profile.userId } });
      return this.profileService.formatProfile(profile, user ?? undefined);
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const defaultProfile = await this.profileService.getDefaultByUserId(user.id);
    if (defaultProfile) return defaultProfile;
    // Legado: usuário sem perfil na tabela Profile (formato antigo)
    let photoUrl = null;
    if (user.photo) {
      photoUrl = user.photo.startsWith('http') ? user.photo : `http://localhost:3000/uploads/${user.photo}`;
    }
    const doc = (user.document ?? '').replace(/\D/g, '');
    const documentFormatted =
      doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : doc.length === 14 ? doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : user.document;
    let birthDateFormatted = user.birthDate;
    if (birthDateFormatted && /^\d{4}-\d{2}-\d{2}$/.test(birthDateFormatted)) {
      const [y, m, d] = birthDateFormatted.split('-');
      birthDateFormatted = `${d}/${m}/${y.slice(2)}`;
    }
    const profileType = (user as any).cnpj || (user as any).companyType ? 'Pessoa Juridica' : 'Pessoa Física';
    const { password, verificationToken, ...userData } = user;
    return { ...userData, photoUrl, profileType, documentFormatted, birthDateFormatted };
  }

  // --- ATUALIZAR PERFIL: id pode ser profileId ou userId (legado) ---
  async updateUserProfile(id: string, data: any, file?: Express.Multer.File) {
    const profile = await this.profileService.getById(id);
    if (profile) {
      return this.profileService.update(id, profile.userId, data, file);
    }
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');
    const dataToUpdate: any = {};
    if (data.name) dataToUpdate.name = data.name;
    if (data.phone) dataToUpdate.phone = data.phone;
    if (data.email) dataToUpdate.email = data.email;
    if (file) dataToUpdate.photo = (file as any).location || file.filename;
    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: dataToUpdate,
      select: { id: true, name: true, email: true, phone: true, photo: true, document: true },
    });
    return { message: 'Perfil atualizado!', user: updatedUser };
  }

  // --- RECUPERAÇÃO DE SENHA ---

  private readonly RESET_TOKEN_EXPIRY_MINUTES = 15;
  private readonly RESEND_COOLDOWN_SECONDS = 60;

  /** Gera token de 4 dígitos para recuperação de senha. */
  private generateResetToken(): string {
    return Math.floor(1000 + Math.random() * 9000).toString();
  }

  /**
   * Solicitar código de recuperação (tela 4/4.1).
   * Envia e-mail com token de 4 dígitos. Cria ou atualiza registro com expiração (15 min).
   */
  async requestPasswordReset(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      // Não revelar se o e-mail existe ou não (segurança)
      return { message: 'Se o e-mail estiver cadastrado, você receberá um código de recuperação.' };
    }

    const token = this.generateResetToken();
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + this.RESET_TOKEN_EXPIRY_MINUTES);

    await this.prisma.passwordResetToken.upsert({
      where: { email: user.email },
      create: { email: user.email, token, expiresAt },
      update: { token, expiresAt },
    });

    try {
      const emailUser = process.env.EMAIL_USER || 'caiogafo@gmail.com';
      const emailInfo = await this.transporter.sendMail({
        from: `"Get Air 🚀" <${emailUser}>`,
        to: user.email,
        subject: 'Código de recuperação de senha - Get Air',
        html: `<h3>Recuperação de senha</h3><p>Seu código de recuperação é: <b>${token}</b></p><p>Ele expira em ${this.RESET_TOKEN_EXPIRY_MINUTES} minutos.</p>`,
      });
      console.log('✅ Email de recuperação enviado:', emailInfo.messageId);
      console.log('📧 Token gerado:', token, 'para:', user.email);
    } catch (error: any) {
      console.error('❌ Erro ao enviar email de recuperação:');
      console.error('   Mensagem:', error.message);
      console.error('   Código:', error.code);
      console.error('   Response:', error.response);
      throw new BadRequestException(`Não foi possível enviar o e-mail: ${error.message}`);
    }

    return { message: 'Se o e-mail estiver cadastrado, você receberá um código de recuperação.' };
  }

  /**
   * Reenviar código (tela 4.2/4.3 - "Reenviar").
   * Respeita cooldown de 60 segundos para evitar spam.
   */
  async resendPasswordResetToken(email: string) {
    const emailNorm = email.trim().toLowerCase();
    const existing = await this.prisma.passwordResetToken.findUnique({
      where: { email: emailNorm },
    });
    if (!existing) {
      return this.requestPasswordReset(email);
    }
    const now = new Date();
    const cooldownEnd = new Date(existing.createdAt.getTime() + this.RESEND_COOLDOWN_SECONDS * 1000);
    if (now < cooldownEnd) {
      const secondsLeft = Math.ceil((cooldownEnd.getTime() - now.getTime()) / 1000);
      throw new BadRequestException(`Aguarde ${secondsLeft} segundos para reenviar o código.`);
    }

    const token = this.generateResetToken();
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + this.RESET_TOKEN_EXPIRY_MINUTES);

    await this.prisma.passwordResetToken.update({
      where: { email: emailNorm },
      data: { token, expiresAt },
    });

    const user = await this.prisma.user.findUnique({ where: { email: emailNorm } });
    if (user) {
      try {
        const emailUser = process.env.EMAIL_USER || 'caiogafo@gmail.com';
        const emailInfo = await this.transporter.sendMail({
          from: `"Get Air 🚀" <${emailUser}>`,
          to: user.email,
          subject: 'Novo código de recuperação - Get Air',
          html: `<h3>Recuperação de senha</h3><p>Seu novo código é: <b>${token}</b></p><p>Ele expira em ${this.RESET_TOKEN_EXPIRY_MINUTES} minutos.</p>`,
        });
        console.log('✅ Email de recuperação reenviado:', emailInfo.messageId);
        console.log('📧 Token gerado:', token, 'para:', user.email);
      } catch (error: any) {
        console.error('❌ Erro ao reenviar email:');
        console.error('   Mensagem:', error.message);
        console.error('   Código:', error.code);
        console.error('   Response:', error.response);
        throw new BadRequestException(`Não foi possível reenviar o e-mail: ${error.message}`);
      }
    }

    return { message: 'Código reenviado. Verifique seu e-mail.' };
  }

  /**
   * Validar token (opcional – front pode ir direto para reset).
   * Retorna sucesso se o token for válido e não expirado.
   */
  async verifyPasswordResetToken(email: string, token: string) {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { email: email.trim().toLowerCase() },
    });
    if (!record || record.token !== token.trim()) {
      throw new BadRequestException('Código inválido.');
    }
    if (new Date() > record.expiresAt) {
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }
    return { valid: true, message: 'Código válido.' };
  }

  /**
   * Redefinir senha (telas 4.4/4.5 → 4.6).
   * Valida e-mail + token, atualiza senha e remove o token.
   */
  async resetPassword(email: string, token: string, newPassword: string) {
    const emailNorm = email.trim().toLowerCase();
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { email: emailNorm },
    });
    if (!record || record.token !== token.trim()) {
      throw new BadRequestException('Código inválido.');
    }
    if (new Date() > record.expiresAt) {
      await this.prisma.passwordResetToken.delete({ where: { email: emailNorm } }).catch(() => {});
      throw new BadRequestException('Código expirado. Solicite um novo.');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { email: emailNorm },
      data: { password: hashedPassword },
    });
    await this.prisma.passwordResetToken.delete({ where: { email: emailNorm } }).catch(() => {});

    return { message: 'Sua senha foi atualizada com sucesso.' };
  }
}