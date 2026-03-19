import { Injectable, BadRequestException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JwtService } from '@nestjs/jwt';
import { ProfileService } from '../profile/profile.service';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';
import axios from 'axios';

/** Timeout para envio de email: resposta ao usuário em no máximo ~15s. */
const EMAIL_SEND_TIMEOUT_MS = 12000;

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
      auth: { user: emailUser, pass: emailPass },
      connectionTimeout: 8000,
      greetingTimeout: 5000,
      tls: { rejectUnauthorized: true },
    });

    if (!process.env.RESEND_API_KEY) {
      this.transporter.verify((error) => {
        if (error) {
          console.error('❌ Erro na configuração do email:', error.message);
          console.error('📧 Verifique EMAIL_USER/EMAIL_PASS ou use RESEND_API_KEY para envio rápido.');
        } else {
          console.log('✅ Serviço de email (Gmail) configurado.');
        }
      });
    } else {
      console.log('✅ Serviço de email: Resend (envio rápido).');
    }
  }

  /**
   * Envia email com timeout de 12s. Se RESEND_API_KEY estiver definido, usa Resend (entrega em segundos).
   * Caso contrário usa Gmail SMTP. Nunca bloqueia o usuário por mais de ~15s.
   */
  private async sendCodeEmail(to: string, subject: string, html: string, fromName: string = 'Get Air 🚀'): Promise<void> {
    const fromEmail = process.env.RESEND_API_KEY
      ? 'onboarding@resend.dev'
      : (process.env.EMAIL_USER || 'caiogafo@gmail.com');

    const sendWithTimeout = async (): Promise<void> => {
      if (process.env.RESEND_API_KEY) {
        try {
          const res = await axios.post(
            'https://api.resend.com/emails',
            {
              from: `${fromName} <${fromEmail}>`,
              to: [to],
              subject,
              html,
            },
            {
              headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
              timeout: EMAIL_SEND_TIMEOUT_MS,
            },
          );
          if (res.data?.id) console.log('✅ Email enviado (Resend):', res.data.id);
        } catch (err: any) {
          const status = err.response?.status;
          const resendMsg = err.response?.data?.message || err.response?.data?.msg;
          console.error('❌ Resend API:', status, resendMsg || err.message);
          if (err.response?.data) console.error('   Resend response:', JSON.stringify(err.response.data));
          if (status === 403) {
            throw new Error(
              'Resend recusou o envio (403). Verifique RESEND_API_KEY no .env e se o domínio está verificado. Ou remova RESEND_API_KEY para usar Gmail.',
            );
          }
          throw err;
        }
      } else {
        await this.transporter.sendMail({
          from: `"${fromName}" <${fromEmail}>`,
          to,
          subject,
          html,
        });
      }
    };

    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Timeout no envio do e-mail. Tente "Reenviar código" em alguns segundos.')), EMAIL_SEND_TIMEOUT_MS);
    });

    await Promise.race([sendWithTimeout(), timeoutPromise]);
  }

  /** Normaliza valor de campo multipart: array de 1 elemento → string, null/undefined → undefined */
  private normalizeField(val: any): string | undefined {
    if (val == null) return undefined;
    if (Array.isArray(val)) return val[0] ?? undefined;
    return String(val);
  }

  // --- REGISTRO ---
  async register(data: any, file?: Express.Multer.File) {
    // Normaliza todos os campos (multipart pode enviar arrays)
    const norm = (k: string) => this.normalizeField(data[k]);

    const email = norm('email');
    const document = norm('document');
    const password = norm('password');
    const name = norm('name');
    const phone = norm('phone');
    const cep = norm('cep');
    const address = norm('address');
    const number = norm('number');
    const neighborhood = norm('neighborhood');
    const city = norm('city');
    const state = norm('state');

    // Campos opcionais
    const complement = norm('complement') ?? null;
    const addressNickname = norm('addressNickname') ?? null;
    const altPhone = norm('altPhone') ?? null;
    const birthDate = norm('birthDate') ?? null;
    const roleRaw = norm('role') ?? 'CLIENTE';

    // Campos PJ opcionais
    const companyName = norm('companyName') ?? null;
    const tradingName = norm('tradingName') ?? null;
    const cnpj = norm('cnpj') ?? null;
    const companyType = norm('companyType') ?? null;
    const legalRepName = norm('legalRepName') ?? null;
    const legalRepCpf = norm('legalRepCpf') ?? null;
    const category = norm('category') ?? null;
    const workDescription = norm('workDescription') ?? null;

    const requiredFields = [
      'email',
      'document',
      'password',
      'name',
      'phone',
      'cep',
      'address',
      'number',
      'city',
      'state',
    ] as const;
    const required = { email, document, password, name, phone, cep, address, number, city, state };
    const missing = (requiredFields as readonly string[]).filter(
      (k) => required[k as keyof typeof required] == null || !(required[k as keyof typeof required] as string).trim(),
    );
    if (missing.length) {
      throw new BadRequestException(
        `Campos obrigatórios para registro: ${requiredFields.join(', ')}. Faltando: ${missing.join(', ')}.`,
      );
    }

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

    const roleValue = roleRaw.toUpperCase() === 'TECNICO' ? 'TECNICO' : 'CLIENTE';
    const user = await this.prisma.user.create({
      data: {
        name,
        email,
        document,
        phone,
        altPhone,
        birthDate,
        cep,
        address,
        number,
        complement,
        neighborhood: neighborhood ?? '',
        city,
        state,
        addressNickname,
        role: roleValue,
        password: hashedPassword,
        photo: photoPath,
        verificationToken: generatedToken,
        isVerified: false,
        companyName,
        tradingName,
        cnpj,
        companyType,
        legalRepName,
        legalRepCpf,
        category,
        workDescription,
      },
    });

    await this.prisma.profile.create({
      data: {
        userId: user.id,
        role: roleValue,
        isDefault: true,
        name: user.name,
        document: user.document,
        birthDate,
        photo: photoPath,
        cep: user.cep,
        address: user.address,
        number: user.number,
        complement,
        neighborhood: user.neighborhood,
        city: user.city,
        state: user.state,
        addressNickname,
        companyName,
        tradingName,
        cnpj,
        companyType,
        legalRepName,
        legalRepCpf,
        category,
        workDescription,
      },
    });

    try {
      await this.sendCodeEmail(
        email,
        'Seu código de verificação Get Air',
        `<h3>Olá, ${data.name}!</h3><p>Seu código de ativação é: <b>${generatedToken}</b></p>`,
      );
      console.log('📧 Token gerado:', generatedToken, 'para:', email);
    } catch (error: any) {
      console.error('❌ Erro ao enviar email de verificação:', error?.message || error);
      let msg = error?.message || 'Não foi possível enviar o e-mail. Verifique o endereço e tente "Reenviar código" em alguns segundos.';
      if (msg.includes('status code 403')) {
        msg =
          'Serviço de e-mail recusou o envio (403). Verifique RESEND_API_KEY no .env ou use Gmail (remova RESEND_API_KEY).';
      }
      throw new BadRequestException(msg);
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
    const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
    const password = data.password;

    // DEBUG login (remover depois que o front estiver ok)
    console.log('[LOGIN] Recebido:', { email, passwordPresent: !!password, bodyKeys: data ? Object.keys(data) : [] });

    if (!email) throw new UnauthorizedException('E-mail ou senha incorretos.');

    const user = await this.prisma.user.findUnique({ where: { email } });
    console.log('[LOGIN] Usuário encontrado:', user ? `${user.email} role=${user.role}` : 'não');

    if (!user) throw new UnauthorizedException('E-mail ou senha incorretos.');

    const passwordMatch = await bcrypt.compare(password, user.password);
    console.log('[LOGIN] Senha confere:', passwordMatch);

    if (!passwordMatch) throw new UnauthorizedException('E-mail ou senha incorretos.');

    const token = this.jwtService.sign({ id: user.id, role: user.role });

    const doc = (user.document ?? '').replace(/\D/g, '');
    const documentFormatted =
      doc.length === 11 ? doc.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : doc.length === 14 ? doc.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : user.document;
    let birthDateFormatted = user.birthDate;
    if (birthDateFormatted && /^\d{4}-\d{2}-\d{2}$/.test(birthDateFormatted)) {
      const [y, m, d] = birthDateFormatted.split('-');
      birthDateFormatted = `${d}/${m}/${y.slice(2)}`;
    }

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
        document: user.document,
        documentFormatted,
        birthDate: user.birthDate,
        birthDateFormatted: birthDateFormatted ?? user.birthDate,
      },
    };
  }

  /** Token universal de teste – só aceito quando NODE_ENV !== 'production' */
  private readonly DEV_VERIFICATION_TOKEN = '1234';

  /** Códigos de apresentação – sempre aceitos para a demo. REMOVER depois da apresentação. */
  // Nota: 1684 é o token fixo solicitado para homolog/teste.
  // O envio do token por e-mail continua ocorrendo normalmente em `register`/`resendVerificationToken`.
  private readonly PRESENTATION_CODES = ['1597', '1456', '9513', '1684', '1587', '1970'];

  // --- VERIFICAR TOKEN ---
  async verifyToken(data: any) {
    const { email, token } = data;
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new BadRequestException('Token inválido.');
    }

    const tokenValido =
      user.verificationToken === token ||
      (process.env.NODE_ENV !== 'production' && token === this.DEV_VERIFICATION_TOKEN) ||
      this.PRESENTATION_CODES.includes(String(token).trim());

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
    if (email == null || typeof email !== 'string') {
      throw new BadRequestException('E-mail é obrigatório.');
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return { message: 'Se o e-mail estiver cadastrado, você receberá um código de verificação.' };
    }

    try {
      const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

      if (!user) {
        return { message: 'Se o e-mail estiver cadastrado, você receberá um código de verificação.' };
      }

      if (user.isVerified) {
        throw new BadRequestException('Este e-mail já está verificado.');
      }

      const newToken = Math.floor(1000 + Math.random() * 9000).toString();

      await this.prisma.user.update({
        where: { email: user.email },
        data: { verificationToken: newToken },
      });

      await this.sendCodeEmail(
        user.email,
        'Seu código de verificação Get Air',
        `<h3>Olá, ${user.name}!</h3><p>Seu novo código de ativação é: <b>${newToken}</b></p>`,
      );
      console.log('📧 Novo token gerado:', newToken, 'para:', user.email);

      const res: any = { message: 'Se o e-mail estiver cadastrado, você receberá um código de verificação.' };
      if (process.env.NODE_ENV !== 'production') {
        res.devVerificationToken = newToken;
      }
      return res;
    } catch (error: any) {
      if (error instanceof BadRequestException) throw error;
      console.error('❌ resendVerificationToken:', error?.message ?? error);
      console.error(error?.stack);
      throw new BadRequestException(
        error?.message || 'Não foi possível reenviar o código. Tente novamente em alguns segundos.',
      );
    }
  }

  // --- ALTERAR SENHA VIA PERFIL (valida senha atual) ---
  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    if (!currentPassword || !newPassword) {
      throw new BadRequestException('Senha atual e nova senha são obrigatórias.');
    }
    if (newPassword.length < 6) {
      throw new BadRequestException('A nova senha deve ter no mínimo 6 caracteres.');
    }
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new BadRequestException('Usuário não encontrado.');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new BadRequestException('Senha atual incorreta.');

    const hashed = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { password: hashed } });
    return { message: 'Senha alterada com sucesso!' };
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

  // --- LOGIN SOCIAL (Google, Facebook, Apple) ---
  async loginWithSocial(data: { provider: string; socialId: string; email: string; name?: string; photo?: string }) {
    const { provider, socialId, email, name, photo } = data;

    // 1. Busca por socialId + provider (usuário já vinculou antes)
    let user = await this.prisma.user.findFirst({
      where: { socialProvider: provider, socialId },
    });

    // 2. Se não achou pelo socialId, busca pelo e-mail
    if (!user && email) {
      user = await this.prisma.user.findUnique({ where: { email } });

      if (user) {
        // Vincula o provedor social à conta existente
        user = await this.prisma.user.update({
          where: { id: user.id },
          data: { socialProvider: provider, socialId, isVerified: true },
        });
      }
    }

    // 3. Cria conta automaticamente se não existir
    if (!user) {
      if (!email) {
        throw new BadRequestException('O provedor não retornou um e-mail. Cadastre-se manualmente.');
      }

      user = await this.prisma.user.create({
        data: {
          name: name || email.split('@')[0],
          email,
          document: `social-${provider}-${socialId}`,
          phone: '',
          cep: '',
          address: '',
          number: '',
          neighborhood: '',
          city: '',
          state: '',
          password: await bcrypt.hash(Math.random().toString(36), 10),
          photo: photo ?? null,
          role: 'CLIENTE',
          isVerified: true,
          socialProvider: provider,
          socialId,
        },
      });

      await this.prisma.profile.create({
        data: {
          userId: user.id,
          role: 'CLIENTE',
          isDefault: true,
          name: user.name,
          document: user.document,
          photo: user.photo,
          cep: '',
          address: '',
          number: '',
          neighborhood: '',
          city: '',
          state: '',
        },
      });
    }

    const token = this.jwtService.sign({ id: user.id, role: user.role });

    return {
      message: 'Login realizado com sucesso!',
      token,
      isNewUser: !user.phone,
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

  // --- BIOMETRIA: REGISTRAR CHAVE ---
  async registerBiometric(userId: string, biometricKey: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado.');

    await this.prisma.user.update({
      where: { id: userId },
      data: { biometricKey },
    });

    return { message: 'Biometria registrada com sucesso!' };
  }

  // --- BIOMETRIA: LOGIN ---
  async loginWithBiometric(userId: string, biometricKey: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('Usuário não encontrado.');
    if (!user.biometricKey) throw new UnauthorizedException('Biometria não cadastrada para este usuário.');
    if (user.biometricKey !== biometricKey) throw new UnauthorizedException('Biometria inválida.');

    const token = this.jwtService.sign({ id: user.id, role: user.role });

    return {
      message: 'Login por biometria realizado com sucesso!',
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
      await this.sendCodeEmail(
        user.email,
        'Código de recuperação de senha - Get Air',
        `<h3>Recuperação de senha</h3><p>Seu código de recuperação é: <b>${token}</b></p><p>Ele expira em ${this.RESET_TOKEN_EXPIRY_MINUTES} minutos.</p>`,
      );
      console.log('📧 Token gerado:', token, 'para:', user.email);
    } catch (error: any) {
      console.error('❌ Erro ao enviar email de recuperação:', error?.message || error);
      throw new BadRequestException(error?.message || 'Não foi possível enviar o e-mail.');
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
        await this.sendCodeEmail(
          user.email,
          'Novo código de recuperação - Get Air',
          `<h3>Recuperação de senha</h3><p>Seu novo código é: <b>${token}</b></p><p>Ele expira em ${this.RESET_TOKEN_EXPIRY_MINUTES} minutos.</p>`,
        );
        console.log('📧 Token gerado:', token, 'para:', user.email);
      } catch (error: any) {
        console.error('❌ Erro ao reenviar email:', error?.message || error);
        throw new BadRequestException(error?.message || 'Não foi possível reenviar o e-mail.');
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
    const tokenTrim = token.trim();
    const tokenUniversoAceito = this.PRESENTATION_CODES.includes(tokenTrim);

    if (!record) {
      // Mantém o comportamento: só permite reset após solicitar o código.
      if (tokenUniversoAceito) {
        throw new BadRequestException('Solicite um código de recuperação antes de validar.');
      }
      throw new BadRequestException('Código inválido.');
    }

    // Se for um código fixo da apresentação, valida mesmo sem bater com o token registrado.
    if (tokenUniversoAceito) {
      return { valid: true, message: 'Código válido.' };
    }

    if (record.token !== tokenTrim) {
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
    const tokenTrim = token.trim();
    const tokenUniversoAceito = this.PRESENTATION_CODES.includes(tokenTrim);

    if (!record) {
      throw new BadRequestException('Código inválido.');
    }

    // Se for um código fixo da apresentação, permite reset mesmo sem bater com o token registrado.
    // Ainda garante que o fluxo foi iniciado (record existe).
    if (!tokenUniversoAceito) {
      if (record.token !== tokenTrim) {
        throw new BadRequestException('Código inválido.');
      }
      if (new Date() > record.expiresAt) {
        await this.prisma.passwordResetToken
          .delete({ where: { email: emailNorm } })
          .catch(() => {});
        throw new BadRequestException('Código expirado. Solicite um novo.');
      }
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