#!/usr/bin/env node
import { execSync } from 'child_process';
import { prisma } from '../src/lib/prisma.js';
import { hash } from '@node-rs/bcrypt';

async function setup() {
  console.log('🚀 Setting up OAuth 2.0 Authorization Server...');

  try {
    // Check if database is accessible
    await prisma.$connect();
    console.log('✅ Database connection established');

    // Run migrations
    console.log('📦 Running database migrations...');
    execSync('npx prisma migrate dev --name init', { stdio: 'inherit' });

    // Generate Prisma client
    console.log('🔧 Generating Prisma client...');
    execSync('npx prisma generate', { stdio: 'inherit' });

    // Create demo users with known IDs
    console.log('👤 Creating demo users...');
    
    const testUser = await prisma.user.upsert({
      where: { email: 'test@example.com' },
      update: {},
      create: {
        id: 'test-user-id', // Fixed ID for demo
        email: 'test@example.com',
        passwordHash: await hash('password123', 12),
        firstName: 'Test',
        lastName: 'User',
        emailVerified: true,
      },
    });

    const adminUser = await prisma.user.upsert({
      where: { email: 'admin@example.com' },
      update: {},
      create: {
        id: 'admin-user-id', // Fixed ID for demo
        email: 'admin@example.com',
        passwordHash: await hash('admin123', 12),
        firstName: 'Admin',
        lastName: 'User',
        emailVerified: true,
      },
    });

    // Seed database with demo data
    console.log('🌱 Seeding database...');
    execSync('npm run db:seed', { stdio: 'inherit' });

    console.log('\n🎉 Setup complete!');
    console.log('\n📋 Demo Information:');
    console.log('Server: http://localhost:3000');
    console.log('Health: http://localhost:3000/health');
    console.log('Discovery: http://localhost:3000/.well-known/openid_configuration');
    console.log('\n👥 Demo Users:');
    console.log('- Test User: test@example.com / password123');
    console.log('- Admin User: admin@example.com / admin123');
    console.log('\n🏢 Demo Clients:');
    console.log('- Public Client: demo-public-client');
    console.log('- Confidential Client: demo-confidential-client / super-secret-client-secret');

    console.log('\n🚀 Start the server with: npm run dev');
    console.log('🐳 Or with Docker: docker-compose up');

  } catch (error) {
    console.error('❌ Setup failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

setup();