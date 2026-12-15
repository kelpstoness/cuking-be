import { describe, it, expect, vi } from 'vitest';
import { AppError } from '../../src/utils/appError.js';
import { HttpStatus } from '../../src/constants/httpStatus.js';
import { errorHandler } from '../../src/middlewares/errorHandler.middleware.js';

describe('AppError Utility & errorHandler Postgres Mapping', () => {
  it('should initialize operational error with default values and optional code', () => {
    const error = new AppError('Resource not found', HttpStatus.NOT_FOUND, null, 'NOT_FOUND_CODE');

    expect(error.message).toBe('Resource not found');
    expect(error.statusCode).toBe(404);
    expect(error.status).toBe('fail');
    expect(error.isOperational).toBe(true);
    expect(error.code).toBe('NOT_FOUND_CODE');
  });

  it('should set status to error for 500 status codes', () => {
    const error = new AppError('Server explosion', HttpStatus.INTERNAL_SERVER_ERROR);

    expect(error.statusCode).toBe(500);
    expect(error.status).toBe('error');
    expect(error.isOperational).toBe(true);
    expect(error.code).toBeNull();
  });

  it('should forward operational error code and request_id without leaking raw Postgres codes', () => {
    const mockReq = {
      ip: '127.0.0.1',
      method: 'POST',
      originalUrl: '/api/v1/adoptions/tickets',
      headers: {},
      requestId: '3f1c9a2e',
    };
    const makeRes = () => {
      const res = { status: vi.fn(), json: vi.fn(), locals: { requestId: '3f1c9a2e' } };
      res.status.mockReturnValue(res);
      return res;
    };

    const opRes = makeRes();
    const opErr = new AppError('Limit reached', 409, null, 'ACTIVE_TICKET_LIMIT');
    errorHandler(opErr, mockReq, opRes, vi.fn());
    expect(opRes.status).toHaveBeenCalledWith(409);
    expect(opRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: 'ACTIVE_TICKET_LIMIT',
        request_id: '3f1c9a2e',
      })
    );

    const resFk = makeRes();
    errorHandler({ code: '23503', table: 'adoption_tickets', message: 'fk' }, mockReq, resFk, vi.fn());
    expect(resFk.status).toHaveBeenCalledWith(409);
    expect(resFk.json.mock.calls[0][0]).not.toHaveProperty('code');
    expect(resFk.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('adopsi'),
        request_id: '3f1c9a2e',
      })
    );

    const resDup = makeRes();
    errorHandler({ code: '23505', message: 'dup' }, mockReq, resDup, vi.fn());
    expect(resDup.status).toHaveBeenCalledWith(409);
    expect(resDup.json.mock.calls[0][0]).not.toHaveProperty('code');

    const resUuid = makeRes();
    errorHandler({ code: '22P02', message: 'bad uuid' }, mockReq, resUuid, vi.fn());
    expect(resUuid.status).toHaveBeenCalledWith(400);
    expect(resUuid.json.mock.calls[0][0]).not.toHaveProperty('code');
  });
});

