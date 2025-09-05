import { PrismaClient, ScopeCategory, ScopeSensitivity } from '@prisma/client';
import { hash } from '@node-rs/bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create default scopes
  const scopes = [
    {
      name: 'openid',
      description: 'OpenID Connect authentication',
      category: ScopeCategory.READ,
      sensitivity: ScopeSensitivity.PUBLIC,
      isDefault: true,
    },
    {
      name: 'profile',
      description: 'Access to user profile information',
      category: ScopeCategory.READ,
      sensitivity: ScopeSensitivity.PUBLIC,
      isDefault: true,
    },
    {
      name: 'email',
      description: 'Access to user email address',
      category: ScopeCategory.READ,
      sensitivity: ScopeSensitivity.PRIVATE,
      isDefault: true,
    },
    {
      name: 'read:profile',
      description: 'Read user profile information',
      category: ScopeCategory.READ,
      sensitivity: ScopeSensitivity.PUBLIC,
      isDefault: false,
    },
    {
      name: 'write:profile',
      description: 'Update user profile information',
      category: ScopeCategory.WRITE,
      sensitivity: ScopeSensitivity.PRIVATE,
      isDefault: false,
    },
    {
      name: 'read:email',
      description: 'Read user email address',
      category: ScopeCategory.READ,
      sensitivity: ScopeSensitivity.PRIVATE,
      isDefault: false,
    },
    {
      name: 'admin:users',
      description: 'Administrative access to user management',
      category: ScopeCategory.ADMIN,
      sensitivity: ScopeSensitivity.RESTRICTED,
      isDefault: false,
    },
    {
      name: 'admin:clients',
      description: 'Administrative access to client management',
      category: ScopeCategory.ADMIN,
      sensitivity: ScopeSensitivity.RESTRICTED,
      isDefault: false,
    },
  ];

  for (const scope of scopes) {
    await prisma.scope.upsert({
      where: { name: scope.name },
      update: scope,
      create: scope,
    });
  }

  console.log('✅ Created default scopes');

  // Create test user
  const testUser = await prisma.user.upsert({
    where: { email: 'test@example.com' },
    update: {},
    create: {
      email: 'test@example.com',
      passwordHash: await hash('password123', 12),
      firstName: 'Test',
      lastName: 'User',
      emailVerified: true,
    },
  });

  console.log('✅ Created test user:', testUser.email);

  // Create demo OAuth client (public client)
  const publicClient = await prisma.client.upsert({
    where: { clientId: 'demo-public-client' },
    update: {},
    create: {
      clientId: 'demo-public-client',
      clientSecret: null, // Public client
      clientType: 'PUBLIC',
      name: 'Demo Public Client',
      description: 'A demo public client for testing OAuth flows',
      redirectUris: [
        'http://localhost:3001/auth/callback',
        'http://localhost:3002/callback',
        'myapp://oauth/callback',
      ],
      grantTypes: ['AUTHORIZATION_CODE', 'REFRESH_TOKEN'],
      responseTypes: ['CODE'],
      scopes: ['openid', 'profile', 'email', 'read:profile', 'read:email'],
    },
  });

  console.log('✅ Created demo public client:', publicClient.clientId);

  // Create demo OAuth client (confidential client)
  const confidentialClient = await prisma.client.upsert({
    where: { clientId: 'demo-confidential-client' },
    update: {},
    create: {
      clientId: 'demo-confidential-client',
      clientSecret: await hash('super-secret-client-secret', 12),
      clientType: 'CONFIDENTIAL',
      name: 'Demo Confidential Client',
      description: 'A demo confidential client for server-side applications',
      redirectUris: [
        'https://myapp.com/auth/callback',
        'http://localhost:8080/oauth/callback',
      ],
      grantTypes: ['AUTHORIZATION_CODE', 'CLIENT_CREDENTIALS', 'REFRESH_TOKEN'],
      responseTypes: ['CODE'],
      scopes: ['openid', 'profile', 'email', 'read:profile', 'write:profile', 'read:email'],
    },
  });

  console.log('✅ Created demo confidential client:', confidentialClient.clientId);

  // Create admin user
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash: await hash('admin123', 12),
      firstName: 'Admin',
      lastName: 'User',
      emailVerified: true,
    },
  });

  console.log('✅ Created admin user:', adminUser.email);

  console.log('🎉 Database seeded successfully!');
  console.log('\n📋 Demo Credentials:');
  console.log('Test User: test@example.com / password123');
  console.log('Admin User: admin@example.com / admin123');
  console.log('Public Client ID: demo-public-client');
  console.log('Confidential Client ID: demo-confidential-client');
  console.log('Confidential Client Secret: super-secret-client-secret');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });