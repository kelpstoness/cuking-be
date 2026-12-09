import crypto from 'crypto';
import { AdoptionRepository } from '../repositories/adoption.repository.js';
import { CatRepository } from '../repositories/cat.repository.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { CatService } from './cat.service.js';
import { env } from '../config/env.js';
import {
  encodeAdopterVector,
  scoreCatForAdopter,
  evaluateAdoptionRisk,
} from '../utils/adoptionMatcher.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { logger } from '../utils/logger.js';

const ALLOWED_STATUS_TRANSITIONS = {
  'Menunggu Konfirmasi WA': ['Jadwal Wawancara Disepakati', 'Ditolak', 'Dibatalkan'],
  'Jadwal Wawancara Disepakati': ['Wawancara Selesai', 'Ditolak', 'Dibatalkan'],
  'Wawancara Selesai': ['Disetujui (Diadopsi)', 'Ditolak'],
  'Disetujui (Diadopsi)': ['Dikembalikan'],
  Ditolak: [],
  Dibatalkan: [],
  Dikembalikan: [],
};

export const generateTicketCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ADP-${year}-${suffix}`;
};

const formatWaNumber = (raw) => {
  const digits = String(raw || '6281234567890').replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits || '6281234567890';
};

export class AdoptionService {
  static async buildWhatsappConfirmationUrl(ticket, cat) {
    let cafeWa = '6281234567890';
    try {
      const settings = await SiteSettingRepository.getFirst();
      if (settings?.whatsapp_number) {
        cafeWa = formatWaNumber(settings.whatsapp_number);
      }
    } catch {
      // Fall back to default WA number
    }

    const message = [
      'Halo Kak Meydi / Admin Bilik Kucing! Saya ingin konfirmasi pengajuan adopsi:',
      `• Kode Tiket: ${ticket.ticket_code}`,
      `• Kucing: ${cat.name} (${cat.cat_code})`,
      `• Nama Pemohon: ${ticket.applicant_name}`,
      `• Domisili: ${ticket.city_or_address}`,
      `• Usulan Tanggal Wawancara: ${ticket.proposed_interview_date}${ticket.proposed_interview_time ? ` (${ticket.proposed_interview_time})` : ''}`,
    ].join('\n');

    return `https://wa.me/${cafeWa}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Call external AI recommendation endpoint when configured; fall back to local Pencocokan scorer.
   */
  static async computeCandidateScores(adopterProfile, candidates) {
    // shortcut: prototype AI recommendation service call with local Pencocokan fallback until ML endpoint is deployed
    const recUrl = env.AI_MODEL?.RECOMMENDATION_URL;
    let externalByCatId = null;
    let recommendationSource = 'local_pencocokan_fallback';

    if (recUrl && candidates.length > 0) {
      const headers = { 'Content-Type': 'application/json' };
      if (env.AI_MODEL?.WEBHOOK_SECRET) {
        headers['x-ai-webhook-secret'] = env.AI_MODEL.WEBHOOK_SECRET;
      }
      if (env.AI_MODEL?.INBOUND_TOKEN) {
        headers.Authorization = `Bearer ${env.AI_MODEL.INBOUND_TOKEN}`;
      }

      try {
        const res = await fetch(recUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({ adopter: adopterProfile, cats: candidates }),
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const json = await res.json();
          const list = json?.data?.recommendations || json?.recommendations;
          if (Array.isArray(list) && list.length > 0) {
            externalByCatId = new Map(
              list.map((item) => [item.cat_id || item.id, item]).filter(([k]) => Boolean(k))
            );
            recommendationSource = 'ai_service';
          }
        } else {
          logger.warn(`[AI RECOMMENDATION] External service returned ${res.status}, using local fallback`);
        }
      } catch (err) {
        logger.warn(`[AI RECOMMENDATION] External service unreachable (${err.message}), using local fallback`);
      }
    }

    const scored = candidates.map((cat) => {
      const local = scoreCatForAdopter(adopterProfile, cat);
      const ext = externalByCatId?.get(cat.id);
      if (ext && typeof ext.raw_match_score === 'number') {
        return {
          cat,
          cosine_score:
            typeof ext.cosine_score === 'number' ? ext.cosine_score : local.cosine_score,
          total_penalty:
            typeof ext.total_penalty === 'number' ? ext.total_penalty : local.total_penalty,
          raw_match_score: ext.raw_match_score,
          final_priority_score:
            typeof ext.final_priority_score === 'number'
              ? ext.final_priority_score
              : ext.raw_match_score,
          penalty_details: Array.isArray(ext.penalty_details)
            ? ext.penalty_details
            : local.penalty_details,
          match_reasons: ext.match_reasons || local.match_reasons,
          post_processing_note: ext.post_processing_note ?? local.post_processing_note,
          feature_snapshot: local.feature_snapshot,
        };
      }
      return { cat, ...local };
    });

    scored.sort((a, b) => {
      if (b.raw_match_score !== a.raw_match_score) return b.raw_match_score - a.raw_match_score;
      if (b.cosine_score !== a.cosine_score) return b.cosine_score - a.cosine_score;
      return String(a.cat.cat_code).localeCompare(String(b.cat.cat_code));
    });

    return { scored, recommendationSource };
  }

  /**
   * Step 1: Save user Step-1 preferences and generate ranked AI recommendations
   */
  static async submitPreferences(userId, prefInput) {
    const adopterCode = await AdoptionRepository.getNextAdopterCode();
    const encodedVector = encodeAdopterVector(prefInput);
    const adopterProfile = { ...prefInput, adopter_code: adopterCode };

    const candidates = await CatRepository.findForAiFeed({
      status: 'Tersedia',
      includeDeceased: false,
    });

    const { scored, recommendationSource } = await this.computeCandidateScores(
      adopterProfile,
      candidates
    );

    const prefPayload = {
      adopter_code: adopterCode,
      housing_type: prefInput.housing_type,
      care_location: prefInput.care_location,
      existing_cat_count: prefInput.existing_cat_count,
      has_children: prefInput.has_children,
      cat_experience: prefInput.cat_experience,
      daily_alone_hours: prefInput.daily_alone_hours,
      pref_friendly: prefInput.pref_friendly,
      pref_energy: prefInput.pref_energy,
      pref_gender: prefInput.pref_gender || 'Tidak Ada',
      pref_age: prefInput.pref_age || 'Tidak Ada',
      encoded_features: JSON.stringify(encodedVector),
      is_simulated: false,
    };

    const { preference, recommendations } =
      await AdoptionRepository.createPreferenceAndRecommendations(userId, prefPayload, scored);

    return {
      preference,
      recommendation_source: recommendationSource,
      total_candidates: recommendations.length,
      recommendations,
    };
  }

  static async getMyActivePreference(userId) {
    const preference = await AdoptionRepository.findActivePreferenceByUserId(userId);
    if (!preference) {
      throw new AppError(
        'No active adoption preferences found. Please complete Step 1 first.',
        HttpStatus.NOT_FOUND
      );
    }
    return preference;
  }

  static async getMyRecommendations(userId) {
    const preference = await this.getMyActivePreference(userId);
    const recommendations = await AdoptionRepository.findRecommendationsByPreferenceId(preference.id);
    return {
      preference,
      total_candidates: recommendations.length,
      recommendations,
    };
  }

  /**
   * Step 2: Create serious adoption ticket (strictly gated via AI recommendation)
   */
  static async createAdoptionTicket(user, ticketInput) {
    const recommendation = await AdoptionRepository.findRecommendationById(
      ticketInput.recommendation_id
    );
    if (!recommendation) {
      throw new AppError('AI recommendation not found', HttpStatus.NOT_FOUND);
    }
    if (recommendation.user_id !== user.id) {
      throw new AppError(
        'Forbidden: Recommendation does not belong to the current user',
        HttpStatus.FORBIDDEN
      );
    }

    const activePreference = await AdoptionRepository.findActivePreferenceByUserId(user.id);
    if (!activePreference || recommendation.preference_id !== activePreference.id) {
      throw new AppError(
        'Recommendation is outdated. Please submit an adoption ticket using your latest active preferences.',
        HttpStatus.BAD_REQUEST
      );
    }

    // Policy 1A: reject cats whose AI match score is 0
    if (Number(recommendation.raw_match_score) <= 0) {
      throw new AppError(
        'This cat cannot be adopted because the AI compatibility score is 0 due to critical mismatch penalties.',
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    const cat = await CatRepository.findById(recommendation.cat_id);
    if (!cat) {
      throw new AppError('Cat referenced by recommendation no longer exists', HttpStatus.NOT_FOUND);
    }
    if (cat.status !== 'Tersedia' || cat.deceased_date) {
      throw new AppError(
        `Cat ${cat.name} (${cat.cat_code}) is currently not available for adoption (status: ${cat.status})`,
        HttpStatus.CONFLICT
      );
    }

    const existingActiveTicket = await AdoptionRepository.findActiveTicketByUserAndCat(
      user.id,
      cat.id
    );
    if (existingActiveTicket) {
      throw new AppError(
        `You already have an active adoption ticket (${existingActiveTicket.ticket_code}) for this cat`,
        HttpStatus.CONFLICT
      );
    }

    const applicantName = (ticketInput.applicant_name || user.full_name || '').trim();
    const whatsappNumber = (ticketInput.whatsapp_number || user.whatsapp_number || '').trim();
    const cityOrAddress = (ticketInput.city_or_address || user.city_or_address || '').trim();

    if (!applicantName || !whatsappNumber || !cityOrAddress) {
      throw new AppError(
        'applicant_name, whatsapp_number, and city_or_address are required (provide in body or complete your user profile)',
        HttpStatus.UNPROCESSABLE_ENTITY
      );
    }

    // Policy 2A: keep ticket submission open for Red Flag education/review in Admin Dashboard
    const risk = evaluateAdoptionRisk(activePreference, ticketInput, recommendation);

    let ticketCode = generateTicketCode();
    if (await AdoptionRepository.findTicketByCode(ticketCode)) {
      ticketCode = generateTicketCode();
    }

    const created = await AdoptionRepository.createTicket({
      ticket_code: ticketCode,
      user_id: user.id,
      cat_id: cat.id,
      preference_id: activePreference.id,
      recommendation_id: recommendation.id,
      applicant_name: applicantName,
      whatsapp_number: whatsappNumber,
      city_or_address: cityOrAddress,
      financial_readiness: ticketInput.financial_readiness,
      existing_cats_sterilized: ticketInput.existing_cats_sterilized,
      occupation: ticketInput.occupation,
      adoption_reason: ticketInput.adoption_reason,
      readiness_level: ticketInput.readiness_level,
      is_commitment_agreed: true,
      has_red_flag: risk.has_red_flag,
      risk_level: risk.risk_level,
      red_flag_reasons: JSON.stringify(risk.red_flag_reasons),
      proposed_interview_date: ticketInput.proposed_interview_date,
      proposed_interview_time: ticketInput.proposed_interview_time || null,
      status: 'Menunggu Konfirmasi WA',
      is_simulated: false,
    });

    const whatsappConfirmationUrl = await this.buildWhatsappConfirmationUrl(created, cat);
    const fullTicket = await AdoptionRepository.findTicketById(created.id);

    return {
      ...fullTicket,
      whatsapp_confirmation_url: whatsappConfirmationUrl,
    };
  }

  static async getMyTickets(userId, { page = 1, limit = 10, status } = {}) {
    const offset = (page - 1) * limit;
    const { tickets, total } = await AdoptionRepository.findAllTickets({
      limit,
      offset,
      status,
      userId,
    });

    return {
      tickets,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getTicketById(ticketId, currentUser) {
    const ticket = await AdoptionRepository.findTicketById(ticketId);
    if (!ticket) {
      throw new AppError('Adoption ticket not found', HttpStatus.NOT_FOUND);
    }

    if (currentUser.role !== 'admin' && ticket.user_id !== currentUser.id) {
      throw new AppError(
        'Forbidden: You do not have permission to view this adoption ticket',
        HttpStatus.FORBIDDEN
      );
    }

    return ticket;
  }

  static async cancelMyTicket(ticketId, userId) {
    const ticket = await AdoptionRepository.findTicketById(ticketId);
    if (!ticket) {
      throw new AppError('Adoption ticket not found', HttpStatus.NOT_FOUND);
    }
    if (ticket.user_id !== userId) {
      throw new AppError('Forbidden: You can only cancel your own ticket', HttpStatus.FORBIDDEN);
    }

    if (!['Menunggu Konfirmasi WA', 'Jadwal Wawancara Disepakati'].includes(ticket.status)) {
      throw new AppError(
        `Ticket with status "${ticket.status}" can no longer be cancelled by applicant`,
        HttpStatus.BAD_REQUEST
      );
    }

    await AdoptionRepository.updateTicket(ticketId, { status: 'Dibatalkan' });

    if (ticket.status === 'Jadwal Wawancara Disepakati' && ticket.cat?.status === 'Dalam proses') {
      await this.revertCatToAvailableIfNoOtherInterviews(ticket.cat_id, ticketId);
    }

    return AdoptionRepository.findTicketById(ticketId);
  }

  static async getAllTickets({
    page = 1,
    limit = 10,
    status,
    riskLevel,
    hasRedFlag,
    catId,
    search,
  } = {}) {
    const offset = (page - 1) * limit;
    const { tickets, total } = await AdoptionRepository.findAllTickets({
      limit,
      offset,
      status,
      riskLevel,
      hasRedFlag,
      catId,
      search,
    });

    return {
      tickets,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async syncCatStatusFromTicket(catId, newCatPayload) {
    const updatedCat = await CatRepository.update(catId, newCatPayload, null);
    if (!updatedCat) return null;
    await CatService.invalidateCache([catId, updatedCat.cat_code]);
    await CatService.dispatchCatModelEvent({
      event: 'cat.status_changed',
      cat: updatedCat,
    });
    return updatedCat;
  }

  static async revertCatToAvailableIfNoOtherInterviews(catId, excludeTicketId) {
    const otherActive = await AdoptionRepository.countOtherActiveInterviewTicketsForCat(
      catId,
      excludeTicketId
    );
    if (otherActive === 0) {
      await this.syncCatStatusFromTicket(catId, { status: 'Tersedia' });
    }
  }

  static async recordOutcomeTrainingPair(ticket, targetKecocokan, labelingSource) {
    const preference = await AdoptionRepository.findPreferenceById(ticket.preference_id);
    const cat = await CatRepository.findById(ticket.cat_id);
    if (!preference || !cat) return;

    const { feature_snapshot } = scoreCatForAdopter(preference, cat);
    await AdoptionRepository.createTrainingPair({
      preference_id: preference.id,
      cat_id: cat.id,
      feature_snapshot: JSON.stringify(feature_snapshot),
      target_kecocokan: targetKecocokan,
      labeling_source: labelingSource,
    });
  }

  /**
   * Step 3 (Admin / Kak Meydi): Validate ticket state transitions, update schedule/notes,
   * sync cat status (Policy 3A), trigger prototype AI webhook, and record training outcome.
   */
  static async updateTicketByAdmin(ticketId, adminId, updateData) {
    const existing = await AdoptionRepository.findTicketById(ticketId);
    if (!existing) {
      throw new AppError('Adoption ticket not found', HttpStatus.NOT_FOUND);
    }

    const nextStatus = updateData.status;
    if (nextStatus && nextStatus !== existing.status) {
      const allowedNext = ALLOWED_STATUS_TRANSITIONS[existing.status] || [];
      if (!allowedNext.includes(nextStatus)) {
        throw new AppError(
          `Invalid status transition from "${existing.status}" to "${nextStatus}"`,
          HttpStatus.BAD_REQUEST
        );
      }

      if (
        nextStatus === 'Dikembalikan' &&
        !String(updateData.return_reason ?? existing.return_reason ?? '').trim()
      ) {
        throw new AppError(
          'return_reason is required when setting ticket status to Dikembalikan',
          HttpStatus.UNPROCESSABLE_ENTITY
        );
      }
    }

    const payload = {
      reviewed_by: adminId,
      reviewed_at: new Date(),
    };

    if (nextStatus) payload.status = nextStatus;
    if (updateData.scheduled_interview_date !== undefined) {
      payload.scheduled_interview_date = updateData.scheduled_interview_date;
    }
    if (updateData.scheduled_interview_time !== undefined) {
      payload.scheduled_interview_time = updateData.scheduled_interview_time;
    }
    if (updateData.admin_notes !== undefined) {
      payload.admin_notes = updateData.admin_notes;
    }
    if (updateData.return_reason !== undefined) {
      payload.return_reason = updateData.return_reason;
    }

    await AdoptionRepository.updateTicket(ticketId, payload);

    // Policy 3A Cat Status Synchronization + AI Outcome Recording
    if (nextStatus && nextStatus !== existing.status) {
      if (nextStatus === 'Jadwal Wawancara Disepakati') {
        await this.syncCatStatusFromTicket(existing.cat_id, { status: 'Dalam proses' });
      } else if (nextStatus === 'Disetujui (Diadopsi)') {
        await this.syncCatStatusFromTicket(existing.cat_id, {
          status: 'Diadopsi',
          is_in_cafe: 'Tidak',
        });
        await this.recordOutcomeTrainingPair(existing, 1.0, 'adoption_outcome');
      } else if (nextStatus === 'Dikembalikan') {
        await this.syncCatStatusFromTicket(existing.cat_id, {
          status: 'Tersedia',
          is_in_cafe: 'Ya',
        });
        await this.recordOutcomeTrainingPair(existing, 0.0, 'adoption_outcome');
      } else if (nextStatus === 'Ditolak' || nextStatus === 'Dibatalkan') {
        if (existing.cat?.status === 'Dalam proses') {
          await this.revertCatToAvailableIfNoOtherInterviews(existing.cat_id, ticketId);
        }
        if (nextStatus === 'Ditolak' && existing.status === 'Wawancara Selesai') {
          await this.recordOutcomeTrainingPair(existing, 0.0, 'admin_feedback');
        }
      }
    }

    return AdoptionRepository.findTicketById(ticketId);
  }

  static async getTrainingPairs({ page = 1, limit = 50, labelingSource } = {}) {
    const offset = (page - 1) * limit;
    const { pairs, total } = await AdoptionRepository.findTrainingPairs({
      limit,
      offset,
      labelingSource,
    });

    return {
      pairs,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
