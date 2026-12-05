import { StandardSchemaValidationPipe } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';

/**
 * Pilot: preserve the existing global error filter's Zod issue envelope.
 * Only routes that explicitly declare a Standard Schema are handled here.
 */
export function createNativeSchemaPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => new ZodValidationException({ issues }),
  });
}
