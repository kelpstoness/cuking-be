import { describe, it, expect } from 'vitest';
import { AppError } from '../../src/utils/appError.js';
import { HttpStatus } from '../../src/constants/httpStatus.js';

describe('AppError Utility', () => {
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
});

