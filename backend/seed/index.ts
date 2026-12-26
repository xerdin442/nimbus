import { NestFactory } from '@nestjs/core';
import { AppModule } from '@src/app.module';
import { Secrets } from '@src/common/secrets';
import { CINEMA, PASSWORD, PEOPLE } from './data';
import { seed } from './seed';

const main = async () => {
  if (Secrets.NODE_ENV === 'production') {
    throw new Error('The sample cinema is not for production');
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    console.log(`Adding ${CINEMA.name}...`);
    const { publishableKey, secretKey } = await seed(app);

    console.log(`
Sign in at ${Secrets.DASHBOARD_URL} with the password ${PASSWORD}
  Owner    ${PEOPLE.owner.email}
  Manager  ${PEOPLE.manager.email}
  Staff    ${PEOPLE.staff.email}

For the storefront, save both keys in demo/.env.local (they aren't shown again)
  NIMBUS_PUBLISHABLE_KEY=${publishableKey}
  NIMBUS_SECRET_KEY=${secretKey}
`);
  } finally {
    await app.close();
  }
};

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
