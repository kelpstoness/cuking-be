import { AdoptionService } from '../services/adoption.service.js';
import { ApiResponse } from '../utils/apiResponse.js';
import { HttpStatus } from '../constants/httpStatus.js';
import {
  CARE_LOCATIONS,
  DAILY_ALONE_HOURS,
  EXISTING_CAT_COUNTS,
  FINANCIAL_OPTIONS,
  HOUSING_TYPES,
  PREF_AGES,
  PREF_GENDERS,
  READINESS_LEVELS,
  RED_OCCUPATION,
  SAFE_OCCUPATIONS,
  STANDARD_ADOPTION_REASONS,
  STERILIZED_OPTIONS,
  YELLOW_OCCUPATIONS,
} from '../validations/adoption.validation.js';

export class AdoptionController {
  /**
   * GET /api/v1/adoptions/form-options (Public)
   */
  static getFormOptions(_req, res) {
    return ApiResponse.success(
      res,
      'Adoption form options retrieved successfully',
      {
        occupations: {
          safe: SAFE_OCCUPATIONS,
          yellow: YELLOW_OCCUPATIONS,
          red: RED_OCCUPATION,
        },
        adoption_reasons: STANDARD_ADOPTION_REASONS,
        housing_types: HOUSING_TYPES,
        care_locations: CARE_LOCATIONS,
        existing_cat_counts: EXISTING_CAT_COUNTS,
        daily_alone_hours: DAILY_ALONE_HOURS,
        pref_genders: PREF_GENDERS,
        pref_ages: PREF_AGES,
        financial_options: FINANCIAL_OPTIONS,
        sterilized_options: STERILIZED_OPTIONS,
        readiness_levels: READINESS_LEVELS,
      },
      HttpStatus.OK
    );
  }
  /**
   * POST /api/v1/adoptions/preferences (User Login - Step 1)
   */
  static async submitPreferences(req, res, next) {
    try {
      const result = await AdoptionService.submitPreferences(req.user.id, req.body);
      return ApiResponse.success(
        res,
        'Preferences saved and AI cat recommendations generated successfully',
        result,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/preferences/me (User Login)
   */
  static async getMyPreferences(req, res, next) {
    try {
      const preference = await AdoptionService.getMyActivePreference(req.user.id);
      return ApiResponse.success(
        res,
        'Active adoption preferences retrieved successfully',
        preference,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/recommendations/me (User Login)
   */
  static async getMyRecommendations(req, res, next) {
    try {
      const result = await AdoptionService.getMyRecommendations(req.user.id);
      return ApiResponse.success(
        res,
        'AI cat recommendations retrieved successfully',
        result,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/adoptions/tickets (User Login - Step 2)
   */
  static async createTicket(req, res, next) {
    try {
      const ticket = await AdoptionService.createAdoptionTicket(req.user, req.body);
      return ApiResponse.success(
        res,
        'Adoption ticket created successfully',
        ticket,
        HttpStatus.CREATED
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/tickets/me (User Login)
   */
  static async getMyTickets(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const { status } = req.query;

      const result = await AdoptionService.getMyTickets(req.user.id, { page, limit, status });
      return ApiResponse.success(
        res,
        'Your adoption tickets retrieved successfully',
        result.tickets,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/adoptions/tickets/:id/cancel (User Login)
   */
  static async cancelMyTicket(req, res, next) {
    try {
      const updated = await AdoptionService.cancelMyTicket(req.params.id, req.user.id);
      return ApiResponse.success(
        res,
        'Adoption ticket cancelled successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/tickets (Admin Only)
   */
  static async getAllTickets(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
      const {
        status,
        risk_level: riskLevel,
        has_red_flag: hasRedFlagRaw,
        readiness_level: readinessLevel,
        sort_by: sortBy = 'priority',
        cat_id: catId,
        search,
      } = req.query;

      let hasRedFlag;
      if (hasRedFlagRaw === 'true') hasRedFlag = true;
      else if (hasRedFlagRaw === 'false') hasRedFlag = false;

      const result = await AdoptionService.getAllTickets({
        page,
        limit,
        status,
        riskLevel,
        hasRedFlag,
        readinessLevel,
        sortBy,
        catId,
        search,
      });

      return ApiResponse.success(
        res,
        'Adoption tickets retrieved successfully',
        result.tickets,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/tickets/:id (Ticket Owner or Admin)
   */
  static async getTicketById(req, res, next) {
    try {
      const ticket = await AdoptionService.getTicketById(req.params.id, req.user);
      return ApiResponse.success(
        res,
        'Adoption ticket retrieved successfully',
        ticket,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * PATCH /api/v1/adoptions/tickets/:id (Admin Only)
   */
  static async updateTicketByAdmin(req, res, next) {
    try {
      const updated = await AdoptionService.updateTicketByAdmin(
        req.params.id,
        req.user.id,
        req.body
      );
      return ApiResponse.success(
        res,
        'Adoption ticket updated successfully',
        updated,
        HttpStatus.OK
      );
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/adoptions/training-pairs (Admin Only or AI Model Secret)
   */
  static async getTrainingPairs(req, res, next) {
    try {
      const page = Math.max(1, parseInt(req.query.page, 10) || 1);
      const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
      const labelingSource = req.query.labeling_source;

      const result = await AdoptionService.getTrainingPairs({ page, limit, labelingSource });
      return ApiResponse.success(
        res,
        'AI training pairs retrieved successfully',
        result.pairs,
        HttpStatus.OK,
        result.pagination
      );
    } catch (error) {
      next(error);
    }
  }
}
