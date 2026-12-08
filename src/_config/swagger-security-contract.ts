import type { OpenAPIObject } from '@nestjs/swagger';
import { z } from 'zod';
import { ErrorResponseSchema } from '@/libs/modules/response/dto/error.response.dto';

/** Enrich documentation only; runtime guards remain authoritative. */
export function documentGuardContracts(document: OpenAPIObject): void {
  const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
  for (const item of Object.values(document.paths)) {
    for (const method of methods) {
      const operation = item[method];
      if (!operation) continue;
      const security = operation.security ?? [];
      const admin = security.some(
        (requirement) =>
          'adminAccessCookie' in requirement ||
          'adminRefreshCookie' in requirement,
      );
      const userCookie = security.some(
        (requirement) => 'userAccessCookie' in requirement,
      );
      const unsafe = method !== 'get';
      if (unsafe && (admin || userCookie)) {
        const parameters = (operation.parameters ??= []);
        const hasCsrf = parameters.some(
          (parameter) =>
            'name' in parameter &&
            parameter.in === 'header' &&
            parameter.name.toLowerCase() === 'x-xsrf-token',
        );
        if (!hasCsrf) {
          parameters.push({
            in: 'header',
            name: 'x-xsrf-token',
            required: admin,
            schema: { type: 'string' },
            description: admin
              ? 'Must match the xsrf-token cookie.'
              : 'Must match the bf-xsrf-token cookie when using access-cookie authentication.',
          });
        }
      }
      if (!admin) continue;
      const statuses = [
        [401, 'Authentication required'],
        [503, 'Session verification unavailable'],
        ...(unsafe ? [[403, 'Invalid CSRF token or origin']] : []),
      ] as const;
      for (const [status, description] of statuses) {
        operation.responses[String(status)] ??= {
          description: String(description),
          content: {
            'application/json': {
              schema: {
                ...z.toJSONSchema(ErrorResponseSchema, {
                  target: 'openapi-3.0',
                }),
                type: 'object',
              },
            },
          },
        } as NonNullable<
          OpenAPIObject['paths'][string]['get']
        >['responses'][string];
      }
    }
  }
}
