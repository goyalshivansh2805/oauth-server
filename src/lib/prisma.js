import { PrismaClient } from '@prisma/client';
import { appConfig } from '../config/index.js';

const globalForPrisma = globalThis;

export const prisma = globalForPrisma.prisma ??
  new PrismaClient({
    log: appConfig.server.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error'],
    datasources: {
      db: {
        url: appConfig.database.url,
      },
    },
  });

if (appConfig.server.nodeEnv !== 'production') {
  globalForPrisma.prisma = prisma;
}