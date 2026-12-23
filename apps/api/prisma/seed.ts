import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import {
  APP_BRAND_NAME,
  DEFAULT_SUBSCRIPTION_PLANS,
  SPORTS_CATALOG,
} from '@rostersport/shared';
import crypto from 'node:crypto';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const prisma = new PrismaClient();

function hashPasswordArgon2id(password: string): string {
  const nonce = crypto.randomBytes(16);
  const memory = 19456;
  const passes = 2;
  const parallelism = 1;
  const argon2Sync = (
    crypto as unknown as {
      argon2Sync: (
        algo: 'argon2id',
        opts: {
          message: string;
          nonce: Buffer;
          parallelism: number;
          tagLength: number;
          memory: number;
          passes: number;
        }
      ) => Buffer;
    }
  ).argon2Sync;
  const derived = argon2Sync('argon2id', {
    message: password,
    nonce,
    parallelism,
    tagLength: 32,
    memory,
    passes,
  });
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${nonce.toString('base64')}$${derived.toString('base64')}`;
}

async function promptSuperAdminCredentials(): Promise<{
  email: string;
  nombre: string;
  password: string;
}> {
  if (process.env.SEED_SUPER_ADMIN_EMAIL && process.env.SEED_SUPER_ADMIN_PASSWORD) {
    return {
      email: process.env.SEED_SUPER_ADMIN_EMAIL.trim().toLowerCase(),
      nombre: process.env.SEED_SUPER_ADMIN_NAME?.trim() || 'Super Admin RosterSport',
      password: process.env.SEED_SUPER_ADMIN_PASSWORD,
    };
  }

  if (!input.isTTY) {
    throw new Error(
      'No hay consola interactiva disponible. Ejecuta el seed en una terminal interactiva o define SEED_SUPER_ADMIN_EMAIL y SEED_SUPER_ADMIN_PASSWORD temporalmente en la sesión.'
    );
  }

  const rl = readline.createInterface({ input, output });
  try {
    const emailInput = await rl.question('Correo del super_admin [admin@rostersport.local]: ');
    const email = (emailInput.trim() || 'admin@rostersport.local').toLowerCase();
    const nombreInput = await rl.question('Nombre del super_admin [Administrador General]: ');
    const nombre = nombreInput.trim() || 'Administrador General';

    // Read password cleanly without echoing
    output.write('Contraseña del super_admin (mínimo 8 caracteres): ');
    const password = await new Promise<string>((resolve) => {
      const chars: string[] = [];
      input.setRawMode?.(true);
      input.resume();
      const onData = (buf: Buffer) => {
        const ch = buf.toString('utf8');
        if (ch === '\r' || ch === '\n') {
          input.setRawMode?.(false);
          input.removeListener('data', onData);
          output.write('\n');
          resolve(chars.join(''));
        } else if (ch === '\u0003') {
          input.setRawMode?.(false);
          process.exit(1);
        } else if (ch === '\u007f' || ch === '\b') {
          if (chars.length > 0) {
            chars.pop();
            output.write('\b \b');
          }
        } else {
          chars.push(ch);
          output.write('*');
        }
      };
      input.on('data', onData);
    });

    if (password.length < 8) {
      throw new Error('La contraseña del super_admin debe tener al menos 8 caracteres.');
    }

    return { email, nombre, password };
  } finally {
    rl.close();
  }
}

async function main() {
  console.log(`Iniciando seed de ${APP_BRAND_NAME}...`);

  // 1. Platform singleton config
  await prisma.configuracionPlataforma.upsert({
    where: { id: 'singleton' },
    update: { appBrandName: APP_BRAND_NAME },
    create: {
      id: 'singleton',
      appBrandName: APP_BRAND_NAME,
      mercadopagoEnabled: process.env.MERCADOPAGO_ENABLED === 'true',
      defaultTrialDays: 30,
      defaultGraceDays: 7,
    },
  });

  // 2. Folio sequences
  for (const entity of ['ORG', 'TOR', 'EQP', 'JUG', 'JGO', 'COB']) {
    await prisma.folioSequence.upsert({
      where: { entity },
      update: {},
      create: { entity, lastValue: 0 },
    });
  }

  // 3. Subscription plans ($699 MXN/mes y $6,490 MXN/año)
  for (const plan of DEFAULT_SUBSCRIPTION_PLANS) {
    await prisma.planSuscripcion.upsert({
      where: { codigo: plan.codigo },
      update: {
        nombre: plan.nombre,
        precioMxn: plan.precioMxn,
        periodoMeses: plan.periodoMeses,
        diasPrueba: plan.diasPrueba,
        diasGracia: plan.diasGracia,
        destacado: plan.destacado,
      },
      create: {
        codigo: plan.codigo,
        nombre: plan.nombre,
        descripcion:
          plan.codigo === 'ANUAL'
            ? 'Ahorro ~23% frente al pago mensual. Acceso completo a torneos, credenciales QR, rol inteligente y cobros.'
            : 'Suscripción mensual flexible para organizaciones deportivas. Equipos y jugadores gratis.',
        precioMxn: plan.precioMxn,
        periodoMeses: plan.periodoMeses,
        diasPrueba: plan.diasPrueba,
        diasGracia: plan.diasGracia,
        destacado: plan.destacado,
      },
    });
  }

  // 4. Sports & Modalities Catalog (4 sports, 28 modalities)
  for (const sport of SPORTS_CATALOG) {
    const dbSport = await prisma.deporte.upsert({
      where: { clave: sport.clave },
      update: {
        nombre: sport.nombre,
        descripcion: sport.descripcion,
        etiquetaEspacioDefault: sport.etiquetaEspacioDefault,
        etiquetaOficial: sport.etiquetaOficial,
        estadisticasCatalogJson: sport.estadisticasDisponibles as unknown as object,
        desempateDefaultJson: sport.desempateDefault as unknown as object,
      },
      create: {
        clave: sport.clave,
        nombre: sport.nombre,
        descripcion: sport.descripcion,
        etiquetaEspacioDefault: sport.etiquetaEspacioDefault,
        etiquetaOficial: sport.etiquetaOficial,
        estadisticasCatalogJson: sport.estadisticasDisponibles as unknown as object,
        desempateDefaultJson: sport.desempateDefault as unknown as object,
      },
    });

    for (const mod of sport.modalidades) {
      await prisma.modalidadDeporte.upsert({
        where: { clave: mod.clave },
        update: {
          nombre: mod.nombre,
          jugadoresPorEquipo: mod.jugadoresPorEquipo,
          etiquetaEspacioOverride: mod.etiquetaEspacioOverride ?? null,
          reglasDefaultJson: (mod.reglasDefault ?? {}) as object,
        },
        create: {
          deporteId: dbSport.id,
          clave: mod.clave,
          nombre: mod.nombre,
          jugadoresPorEquipo: mod.jugadoresPorEquipo,
          etiquetaEspacioOverride: mod.etiquetaEspacioOverride ?? null,
          reglasDefaultJson: (mod.reglasDefault ?? {}) as object,
        },
      });
    }
  }

  // 5. Initial super_admin (interactive password, never hardcoded)
  const existingAdmin = await prisma.usuario.findFirst({
    where: { rol: 'super_admin' },
  });

  if (existingAdmin) {
    console.log(`super_admin ya existe (${existingAdmin.email}). No se sobrescribe.`);
  } else {
    const creds = await promptSuperAdminCredentials();
    await prisma.usuario.create({
      data: {
        email: creds.email,
        nombre: creds.nombre,
        passwordHash: hashPasswordArgon2id(creds.password),
        rol: 'super_admin',
      },
    });
    console.log(`super_admin creado correctamente: ${creds.email}`);
  }

  console.log('Seed completado con éxito.');
}

main()
  .catch((err) => {
    console.error('Error en seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
