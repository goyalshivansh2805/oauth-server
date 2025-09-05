import { prisma } from '../lib/prisma.js';

export class HealthController {
  async check(req, res) {
    const timestamp = new Date().toISOString();
    const uptime = process.uptime();

    try {
      await prisma.$queryRaw`SELECT 1`;
      const databaseStatus = 'connected';

      const healthCheck = {
        status: 'healthy',
        timestamp,
        uptime,
        database: databaseStatus,
      };

      res.status(200).json(healthCheck);
    } catch (error) {
      const healthCheck = {
        status: 'unhealthy',
        timestamp,
        uptime,
        database: 'disconnected',
        error: error.message,
      };

      res.status(503).json(healthCheck);
    }
  }
}