import {
  BadRequestException,
  StandardSchemaValidationPipe,
} from '@nestjs/common';

export type SchemaIssue = {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[];
  readonly code?: unknown;
  readonly minimum?: unknown;
  readonly maximum?: unknown;
};

/** Retain original schema issue metadata for the HTTP exception filter. */
export class SchemaValidationException extends BadRequestException {
  constructor(public readonly issues: readonly SchemaIssue[]) {
    super({ message: 'Validation failed', statusCode: 400, errors: issues });
  }
}

export function createNativeSchemaPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) => new SchemaValidationException(issues),
  });
}
