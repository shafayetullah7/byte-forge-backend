import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { DrizzleService } from '../src/_db/drizzle/drizzle.service';
import { HealthController } from '../src/modules/platform/controllers/health.controller';

describe('Health HTTP contract (isolated)', () => {
  let app: INestApplication<App>;
  const execute = jest.fn().mockResolvedValue(undefined);

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        { provide: DrizzleService, useValue: { client: { execute } } },
      ],
    }).compile();

    app = module.createNestApplication();
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.setGlobalPrefix('api', { exclude: ['health', 'health/ready'] });
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('exposes the unversioned health endpoint outside the API prefix', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok' });
  });

  it('reports database readiness separately from liveness', async () => {
    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200, { status: 'ok' });
    execute.mockRejectedValueOnce(new Error('fixture database offline'));
    await request(app.getHttpServer()).get('/health/ready').expect(503);
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('does not expose health under the versioned API prefix', async () => {
    await request(app.getHttpServer()).get('/api/v1/health').expect(404);
  });
});
