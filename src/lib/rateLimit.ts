import { NextResponse } from 'next/server';

interface Bucket {
  count: number;
  resetAt: number;
}

const store = new Map<string, Bucket>();

function pruneIfLarge() {
  if (store.size < 2000) return;
  const now = Date.now();
  for (const [k, v] of store.entries()) {
    if (v.resetAt <= now) store.delete(k);
  }
}

export function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
}

export function checkRateLimit(
  scope: string,
  key: string,
  maxAttempts: number,
  windowMs: number
): { allowed: true } | { allowed: false; response: NextResponse } {
  pruneIfLarge();
  const now = Date.now();
  const fullKey = `${scope}:${key}`;
  const current = store.get(fullKey);

  if (!current || current.resetAt <= now) {
    store.set(fullKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (current.count >= maxAttempts) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return {
      allowed: false,
      response: NextResponse.json(
        { error: 'มีการทำรายการเกินจำนวนครั้งที่กำหนด กรุณารอสักครู่แล้วลองใหม่อีกครั้ง' },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfterSec) },
        }
      ),
    };
  }

  current.count += 1;
  return { allowed: true };
}
