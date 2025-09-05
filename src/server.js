import { createApp } from './app.js';
import { appConfig } from './config/index.js';
import { prisma } from './lib/prisma.js';

async function startServer() {
  try {
    console.log('🚀 Starting OAuth 2.0 Authorization Server...');

    await prisma.$connect();
    console.log('✅ Connected to PostgreSQL database');

    const app = createApp();

    const server = app.listen(appConfig.server.port, appConfig.server.host, () => {
      console.log(`🌟 Server running on http://${appConfig.server.host}:${appConfig.server.port}`);
      console.log(`🔧 Environment: ${appConfig.server.nodeEnv}`);
      console.log(`📊 Log level: ${appConfig.server.logLevel}`);
      console.log('🎯 OAuth 2.0 Authorization Server is ready!');
    });

    const shutdown = async () => {
      console.log('\n🛑 Shutting down server...');
      
      server.close(async () => {
        console.log('🔌 HTTP server closed');
        
        await prisma.$disconnect();
        console.log('🗄️  Database connections closed');
        
        console.log('✅ Graceful shutdown complete');
        process.exit(0);
      });

      setTimeout(() => {
        console.error('⚠️  Forced shutdown after timeout');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

process.on('unhandledRejection', (reason, promise) => {
  console.error('🚨 Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('🚨 Uncaught Exception:', error);
  process.exit(1);
});

startServer();