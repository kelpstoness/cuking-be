import { ReservationService } from '../services/reservation.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';

export class ReservationController {
  /**
   * POST /api/v1/reservations (Public / Optional Auth)
   */
  static async create(req, res, next) {
    try {
      const created = await ReservationService.createReservation(req.body, req.user || null);
      return ApiResponse.success(
        res,
        'Table reservation created successfully',
        created,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/reservations/code/:code (Public - check booking status by code)
   */
  static async getByCode(req, res, next) {
    try {
      const reservation = await ReservationService.getReservationByCode(req.params.code);
      return ApiResponse.success(
        res,
        'Reservation retrieved successfully',
        reservation,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/reservations/me (Authenticated User)
   */
  static async getMyReservations(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const status = req.query.status;

      const result = await ReservationService.getReservations({
        page,
        limit,
        status,
        userId: req.user.id,
      });

      return ApiResponse.success(
        res,
        'My reservations retrieved successfully',
        result.reservations,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/reservations (Admin Only)
   */
  static async getAll(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const status = req.query.status;
      const reservationDate = req.query.reservation_date;
      const search = req.query.search;

      const result = await ReservationService.getReservations({
        page,
        limit,
        status,
        reservationDate,
        search,
      });

      return ApiResponse.success(
        res,
        'Reservations retrieved successfully',
        result.reservations,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/reservations/:id (Admin Only)
   */
  static async getById(req, res, next) {
    try {
      const reservation = await ReservationService.getReservationById(req.params.id);
      return ApiResponse.success(
        res,
        'Reservation retrieved successfully',
        reservation,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PUT /api/v1/reservations/:id (Admin Only)
   */
  static async update(req, res, next) {
    try {
      const updated = await ReservationService.updateReservation(
        req.params.id,
        req.body,
        req.user?.id
      );
      return ApiResponse.success(
        res,
        'Reservation updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/reservations/:id/cancel (Authenticated User - owner only)
   */
  static async cancelMyReservation(req, res, next) {
    try {
      const updated = await ReservationService.cancelMyReservation(req.params.id, req.user.id);
      return ApiResponse.success(
        res,
        'Reservation cancelled successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * DELETE /api/v1/reservations/:id (Admin Only)
   */
  static async delete(req, res, next) {
    try {
      await ReservationService.deleteReservation(req.params.id);
      return ApiResponse.success(res, 'Reservation deleted successfully', null, HttpStatus.OK);
    } catch (error) {
      next(error);
    }
  }
}
