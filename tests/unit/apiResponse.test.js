import { describe, it, expect, vi } from 'vitest';
import { ApiResponse } from '../../src/utils/apiResponse.js';
import { HttpStatus } from '../../src/constants/httpStatus.js';

describe('ApiResponse Utility', () => {
  it('should format success response correctly', () => {
    const mockJson = vi.fn();
    const mockStatus = vi.fn().mockReturnValue({ json: mockJson });
    const res = { status: mockStatus };

    const data = { id: 1, name: 'Alice' };
    const meta = { page: 1, limit: 10 };

    ApiResponse.success(res, 'Fetched successfully', data, HttpStatus.OK, meta);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.OK);
    expect(mockJson).toHaveBeenCalledWith({
      success: true,
      message: 'Fetched successfully',
      data,
      meta,
    });
  });

  it('should format error response correctly with errors payload', () => {
    const mockJson = vi.fn();
    const mockStatus = vi.fn().mockReturnValue({ json: mockJson });
    const res = { status: mockStatus };

    const errors = [{ field: 'email', message: 'Invalid email' }];

    ApiResponse.error(res, 'Validation error', HttpStatus.BAD_REQUEST, errors);

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(mockJson).toHaveBeenCalledWith({
      success: false,
      message: 'Validation error',
      errors,
    });
  });

  it('should include error code and request_id when provided', () => {
    const mockJson = vi.fn();
    const mockStatus = vi.fn().mockReturnValue({ json: mockJson });
    const res = { status: mockStatus, locals: { requestId: 'req-abc123' } };

    ApiResponse.error(res, 'Already active', HttpStatus.CONFLICT, null, 'ACTIVE_TICKET_LIMIT');

    expect(mockStatus).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(mockJson).toHaveBeenCalledWith({
      success: false,
      message: 'Already active',
      code: 'ACTIVE_TICKET_LIMIT',
      request_id: 'req-abc123',
    });
  });
});

