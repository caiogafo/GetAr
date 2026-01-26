import admin from 'firebase-admin';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

// Tenta inicializar o Firebase SE houver o arquivo de credenciais
let firebaseInitialized = false;

try {
  // O arquivo serviceAccountKey.json deve estar na raiz do projeto (onde fica o package.json)
  // Você baixa esse arquivo lá no Console do Firebase
  const serviceAccount = require(path.resolve(__dirname, '..', '..', 'serviceAccountKey.json'));

  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });

  firebaseInitialized = true;
  console.log("🔥 Firebase de Notificações conectado com sucesso!");
} catch (error) {
  console.warn("⚠️ Arquivo 'serviceAccountKey.json' não encontrado ou inválido.");
  console.warn("⚠️ As notificações Push serão apenas simuladas no console.");
}

export const sendPushNotification = async (targetToken: string, title: string, body: string) => {
  // Se o token estiver vazio, não faz nada
  if (!targetToken) return;

  // MODO SIMULAÇÃO (Se não configurou Firebase ainda)
  if (!firebaseInitialized) {
    console.log(`\n🔔 [PUSH SIMULADO] Para: ${targetToken}`);
    console.log(`   Título: ${title}`);
    console.log(`   Corpo: ${body}\n`);
    return;
  }

  // MODO REAL (Envia para o celular)
  try {
    await admin.messaging().send({
      token: targetToken,
      notification: {
        title,
        body,
      },
      // Configurações adicionais para Android/iOS
      android: {
        priority: 'high',
        notification: { sound: 'default' }
      },
      apns: {
        payload: {
          aps: { sound: 'default' }
        }
      }
    });
    console.log(`✅ Notificação enviada para ${targetToken.slice(0, 10)}...`);
  } catch (error) {
    console.error("❌ Erro ao enviar notificação:", error);
  }
};