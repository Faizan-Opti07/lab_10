import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CategoriesService } from '../src/categories/categories.service.js';
import { Role } from '../src/common/enums.js';
import { FIXFLOW_STORE } from '../src/storage/fixflow-store.contract.js';
import type { FixflowStore } from '../src/storage/fixflow-store.contract.js';
import type { CategoryRecord } from '../src/storage/storage.types.js';
import { RecordingFakeStore } from './fake-fixflow.store.js';
import { Api, EMAILS, createTestApp } from './helpers.js';

describe('Scenario 10: replacing the FIXFLOW_STORE binding without editing business services', () => {
  describe('whole application running on RecordingFakeStore', () => {
    let app: INestApplication;
    let api: Api;
    const fake = new RecordingFakeStore();

    beforeAll(async () => {
      app = await createTestApp((b) =>
        b.overrideProvider(FIXFLOW_STORE).useValue(fake),
      );
      api = new Api(app);
    });
    afterAll(() => app.close());

    it('serves the API through the replacement store', async () => {
      expect(app.get<FixflowStore>(FIXFLOW_STORE).driver).toBe(
        'recording-fake',
      );
      fake.calls.length = 0;
      const res = await (
        await api.as(EMAILS.dispatcher)
      )
        .get('/api/dashboard')
        .expect(200);
      expect(res.body.data.totalRequests).toBe(6);
      expect(fake.calls).toEqual(
        expect.arrayContaining([
          'findUserByEmail',
          'countRequestsByStatus',
          'feedbackStatsByTechnician',
        ]),
      );
    });
  });

  describe('CategoriesService with a tiny hand-written fake', () => {
    it('uses whatever object is bound to the token', async () => {
      const rows: CategoryRecord[] = [
        {
          id: 7,
          name: 'Fake Category',
          description: 'Only exists in the fake',
          active: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      const tinyFake: Partial<FixflowStore> = {
        driver: 'tiny-fake',
        listCategories: async () => rows,
      };
      const moduleRef = await Test.createTestingModule({
        providers: [
          CategoriesService,
          { provide: FIXFLOW_STORE, useValue: tinyFake },
        ],
      }).compile();
      const service = moduleRef.get(CategoriesService);
      const result = await service.list({
        id: 1,
        email: 'x@x.com',
        fullName: 'X',
        role: Role.REQUESTER,
      });
      expect(result).toEqual(rows);
    });
  });
});
