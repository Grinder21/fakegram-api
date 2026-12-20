import type { Type } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { validate } from '../../src/common/env.validation';
import { GuardsModule } from '../../src/common/guards/guards.module';

export async function createIntegrationModule(feature: Type) {
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, validate }),
      GuardsModule,
      feature,
    ],
  }).compile();
  await module.init();
  return module;
}
