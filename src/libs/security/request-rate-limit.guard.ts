import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { getClientIp } from '@/libs/utils/get-client-ip';

type RatePolicy = {
  name: string;
  perIp: number;
  global: number;
  windowMs: number;
  perEmail?: number;
};

const POLICY = 'request-rate-limit';
export const RateLimit = (policy: RatePolicy) => SetMetadata(POLICY, policy);

type Bucket = { count: number; expiresAt: number };

@Injectable()
export class RequestRateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();
  private nextSweep = 0;
  private readonly maxBuckets = 20_000;

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const policy = this.reflector.get<RatePolicy>(POLICY, context.getHandler());
    if (!policy) return true;
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const now = Date.now();
    if (now >= this.nextSweep) {
      for (const [key, bucket] of this.buckets) {
        if (bucket.expiresAt <= now) this.buckets.delete(key);
      }
      this.nextSweep = now + 60_000;
    }

    const checks: Array<[string, number]> = [
      [policy.name + ':global', policy.global],
      [policy.name + ':ip:' + getClientIp(request), policy.perIp],
    ];
    const body: unknown = request.body;
    if (
      policy.perEmail &&
      body &&
      typeof body === 'object' &&
      'email' in body &&
      typeof body.email === 'string' &&
      body.email.length <= 255
    ) {
      const digest = createHash('sha256')
        .update(body.email.trim().toLowerCase())
        .digest('hex');
      checks.push([policy.name + ':email:' + digest, policy.perEmail]);
    }

    const entries = checks.map(([key, limit]) => {
      const existing = this.buckets.get(key);
      const bucket =
        existing && existing.expiresAt > now
          ? existing
          : { count: 0, expiresAt: now + policy.windowMs };
      return { key, limit, bucket };
    });
    const blocked = entries.find(({ bucket, limit }) => bucket.count >= limit);
    const newKeys = entries.filter(({ key }) => !this.buckets.has(key)).length;
    if (blocked || this.buckets.size + newKeys > this.maxBuckets) {
      response.setHeader(
        'Retry-After',
        String(
          Math.max(
            1,
            Math.ceil(
              ((blocked?.bucket.expiresAt ?? this.nextSweep) - now) / 1000,
            ),
          ),
        ),
      );
      throw new HttpException(
        'Too many requests',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    for (const { key, bucket } of entries) {
      bucket.count++;
      this.buckets.set(key, bucket);
    }
    return true;
  }
}
