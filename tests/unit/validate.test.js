import { describe, it, expect, vi } from 'vitest';
import { z } from 'zod';
import { validate } from '../../src/middlewares/validate.middleware.js';
import { AppError } from '../../src/utils/appError.js';

describe('Validate Middleware', () => {
  const schema = z.object({
    username: z.string().min(3),
    age: z.number().positive(),
  });

  it('should call next() without error if payload is valid', async () => {
    const middleware = validate(schema, 'body');
    const req = { body: { username: 'john', age: 25 } };
    const res = {};
    const next = vi.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.body).toEqual({ username: 'john', age: 25 });
  });

  it('should pass AppError to next() when validation fails', async () => {
    const middleware = validate(schema, 'body');
    const req = { body: { username: 'j', age: -5 } };
    const res = {};
    const next = vi.fn();

    await middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    const errorArg = next.mock.calls[0][0];
    expect(errorArg).toBeInstanceOf(AppError);
    expect(errorArg.statusCode).toBe(422);
    expect(errorArg.errors).toHaveLength(2);
  });
});

