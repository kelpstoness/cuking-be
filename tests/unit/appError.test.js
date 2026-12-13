import { describe, it, expect, vi } from 'vitest';
import { AppError } from '../../src/utils/appError.js';
import { HttpStatus } from '../../src/constants/httpStatus.js';
import { errorHandler } from '../../src/middlewares/errorHandler.middleware.js';

describe('AppError Utility & errorHandler Postgres Mapping', () => {
  it('should initialize operational error with default values', () => {
    const error = new AppError('Resource not found', HttpStatus.NOT_FOUND);

    expect(error.message).toBe('Resource not found');
    expect(error.statusCode).toBe(404);
    expect(error.status).toBe('fail');
    expect(error.isOperational).toBe(true);
  });

  it('should set status to error for 500 status codes', () => {
    const error = new AppError('Server explosion', HttpStatus.INTERNAL_SERVER_ERROR);

    expect(error.statusCode).toBe(500);
    expect(error.status).toBe('error');
    expect(error.isOperational).toBe(true);
  });

  it('should map Postgres error codes 23503, 23505, and 22P02 cleanly', () => {
    const mockReq = { ip: '127.0.0.1', method: 'DELETE', originalUrl: '/api/v1/cats/1', headers: {} };
    const makeRes = () => {
      const res = { status: vi.fn(), json: vi.fn() };
      res.status.mockReturnValue(res);
      return res;
    };

    const resFk = makeRes();
    errorHandler({ code: '23503', table: 'adoption_tickets', message: 'fk' }, mockReq, resFk, vi.fn());
    expect(resFk.status).toHaveBeenCalledWith(409);
    expect(resFk.json).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('adopsi') })
    );

    const resDup = makeRes();
    errorHandler({ code: '23505', message: 'dup' }, mockReq, resDup, vi.fn());
    expect(resDup.status).toHaveBeenCalledWith(409);

    const resUuid = makeRes();
    errorHandler({ code: '22P02', message: 'bad uuid' }, mockReq, resUuid, vi.fn());
    expect(resUuid.status).toHaveBeenCalledWith(400);
  });
});

