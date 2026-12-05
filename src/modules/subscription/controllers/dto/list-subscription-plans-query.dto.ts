import { z } from 'zod';

const listSubscriptionPlansQuerySchema = z.object({
  search: z.string().trim().optional(),
  includeRetired: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  activeForNewOnly: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const ListSubscriptionPlansQueryDtoSchema =
  listSubscriptionPlansQuerySchema;
export type ListSubscriptionPlansQueryDto = import('zod').output<
  typeof ListSubscriptionPlansQueryDtoSchema
>;

export const SubscriptionPlanIdParamDtoSchema = z.object({
  id: z.string().uuid(),
});
export type SubscriptionPlanIdParamDto = import('zod').output<
  typeof SubscriptionPlanIdParamDtoSchema
>;
