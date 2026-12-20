import { Logger } from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { ExpressAdapter } from '@nestjs/platform-express';
import { describe, expect, it, vi } from 'vitest';
import { Prisma } from '../../generated/prisma/client';
import { PrismaExceptionFilter } from './prisma-exception.filter';

describe('PrismaExceptionFilter', () => {
  it.each([
    ['P2002', 409, 'Resource already exists'],
    ['P2025', 404, 'Resource not found'],
    ['P2003', 400, 'Related resource does not exist'],
    ['P9999', 500, 'Internal Server Error'],
  ] as const)(
    'maps %s to HTTP %i without exposing database details',
    (code, status, message) => {
      vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
      const adapter = new ExpressAdapter();
      const reply = vi
        .spyOn(adapter, 'reply')
        .mockImplementation(() => undefined);
      const response = { headersSent: false };
      const context = new ExecutionContextHost([{}, response]);
      const exception = new Prisma.PrismaClientKnownRequestError(
        'Internal database detail',
        {
          code,
          clientVersion: Prisma.prismaVersion.client,
        },
      );

      new PrismaExceptionFilter(adapter).catch(exception, context);

      expect(reply).toHaveBeenCalledExactlyOnceWith(
        response,
        expect.objectContaining({ statusCode: status, message }),
        status,
      );
      expect(JSON.stringify(reply.mock.calls[0][1])).not.toContain(
        'Internal database detail',
      );
    },
  );
});
