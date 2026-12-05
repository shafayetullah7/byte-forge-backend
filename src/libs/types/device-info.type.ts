import { z } from 'zod';
import { DeviceType } from '@/_db/drizzle/enum/device.type.enum';

const deviceTypeSchema = z.nativeEnum(DeviceType);

export const deviceInfoSchema = z.object({
  os: z.object({
    name: z.string(),
    version: z.string(),
  }),
  browser: z.object({
    name: z.string(),
    version: z.string(),
  }),
  device: z.object({
    type: deviceTypeSchema,
    brand: z.string().optional(),
    model: z.string().optional(),
  }),
  isBot: z.boolean(),
});

export type DeviceInfo = z.infer<typeof deviceInfoSchema>;
