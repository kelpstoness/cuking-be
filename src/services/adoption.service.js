import crypto from 'crypto';
import { AdoptionRepository } from '../repositories/adoption.repository.js';
import { CatRepository } from '../repositories/cat.repository.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { CatService } from './cat.service.js';
import { RagService } from './rag.service.js';
import { env } from '../config/env.js';
import {
  encodeAdopterVector,
  scoreCatForAdopter,
  evaluateAdoptionRisk,
} from '../utils/adoptionMatcher.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { ErrorCode } from '../constants/errorCodes.js';
import { logger } from '../utils/logger.js';
import { enqueueWaAdminAlert } from '../queues/notification.queue.js';

const ALLOWED_STATUS_TRANSITIONS = {
  'Menunggu Konfirmasi WA': ['Jadwal Wawancara Disepakati', 'Ditolak', 'Dibatalkan'],
  'Jadwal Wawancara Disepakati': ['Wawancara Selesai', 'Ditolak', 'Dibatalkan'],
  'Wawancara Selesai': ['Disetujui (Diadopsi)', 'Ditolak'],
  'Disetujui (Diadopsi)': ['Dikembalikan'],
  Ditolak: [],
  Dibatalkan: [],
  Dikembalikan: [],
};

export const MAX_ACTIVE_ADOPTION_TICKETS = 1;

export const generateTicketCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `ADP-${year}-${suffix}`;
};

const formatWaNumber = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
};

const roundScore4 = (val) => Math.round(Math.min(1, Math.max(0, Number(val))) * 10000) / 10000;

/**
 * Map internal adopter profile fields to the live Hugging Face OpenAPI AdopterProfile contract.
 */
const buildExternalAdopterPayload = (adopterProfile) => ({
  adopter_id: adopterProfile.adopter_code,
  pref_ramah: Number(adopterProfile.pref_friendly),
  pref_energi: Number(adopterProfile.pref_energy) === 1 ? 'Tenang' : 'Aktif',
  jam_ditinggal: adopterProfile.daily_alone_hours,
  pref_gender: adopterProfile.pref_gender || 'Tidak Ada',
  pref_umur: adopterProfile.pref_age || 'Tidak Ada',
  ada_anak: Number(adopterProfile.has_children) === 1 ? 'Ya' : 'Tidak',
  jml_kucing: adopterProfile.existing_cat_count,
  pengalaman: Number(adopterProfile.cat_experience) === 1 ? 'Berpengalaman' : 'Pemula',
  tipe_hunian: adopterProfile.housing_type,
  // shortcut: AI service currently accepts single enum for lokasi_pemeliharaan, upgrade when AI supports multi-label
  lokasi_pemeliharaan:
    String(adopterProfile.care_location || 'Indoor')
      .split(/[;,]/)
      .map((item) => item.trim())
      .find(Boolean) || 'Indoor',
});

const buildRecommendationSourceNote = ({
  matchedExternalCount,
  totalCandidates,
  fallbackReason = null,
}) => {
  if (matchedExternalCount > 0 && matchedExternalCount === totalCandidates) {
    return 'Kalkulasi rekomendasi berasal dari model AI eksternal';
  }
  if (matchedExternalCount > 0 && matchedExternalCount < totalCandidates) {
    return `Sebagian kalkulasi (${matchedExternalCount}/${totalCandidates} kucing) berasal dari model AI eksternal, sisanya menggunakan fallback backend`;
  }
  return fallbackReason
    ? `Kalkulasi rekomendasi berasal dari fallback backend (${fallbackReason})`
    : 'Kalkulasi rekomendasi berasal dari fallback backend';
};

export class AdoptionService {
  static async buildWhatsappConfirmationUrl(ticket, cat, resolvedSettings = undefined) {
    let settings = resolvedSettings;
    if (settings === undefined) {
      try {
        settings = await SiteSettingRepository.getFirst();
      } catch {
        settings = null;
      }
    }
    const cafeWa = formatWaNumber(settings?.adoption_whatsapp_number || settings?.whatsapp_number);
    if (!cafeWa) return null;

    const formattedInterviewTime = ticket.proposed_interview_time
      ? /wib$/i.test(String(ticket.proposed_interview_time).trim())
        ? String(ticket.proposed_interview_time).trim()
        : `${String(ticket.proposed_interview_time).trim()} WIB`
      : '';

    const lines = [
      'Halo Kak Meydi / Admin Bilik Kucing! Saya ingin konfirmasi pengajuan adopsi:',
      `• Kode Tiket: ${ticket.ticket_code}`,
      `• Kucing: ${cat.name} (${cat.cat_code})`,
      `• Nama Pemohon: ${ticket.applicant_name}`,
      `• Domisili: ${ticket.city_or_address}`,
      `• Kesiapan Adopsi: ${ticket.readiness_level || '-'}`,
    ];
    if (ticket.proposed_interview_date) {
      lines.push(
        `• Usulan Jadwal Wawancara: ${ticket.proposed_interview_date}${formattedInterviewTime ? ` (${formattedInterviewTime})` : ''}`
      );
    }
    const message = lines.join('\n');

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
    let fallbackReason = !recUrl ? 'AI_RECOMMENDATION_URL belum dikonfigurasi' : null;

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
          body: JSON.stringify({ adopter: buildExternalAdopterPayload(adopterProfile) }),
          signal: AbortSignal.timeout(env.AI_MODEL?.TIMEOUT_MS || 10000),
        });
        if (res.ok) {
          const json = await res.json();
          const list = json?.data?.recommendations || json?.recommendations;
          if (Array.isArray(list) && list.length > 0) {
            externalByCatId = new Map(
              list.map((item) => [item.cat_id || item.id, item]).filter(([k]) => Boolean(k))
            );
          } else {
            fallbackReason = 'Model AI eksternal mengembalikan daftar rekomendasi kosong';
          }
        } else {
          fallbackReason = `Model AI eksternal mengembalikan HTTP ${res.status}`;
          logger.warn(`[AI RECOMMENDATION] External service returned ${res.status}, using local fallback`);
        }
      } catch (err) {
        fallbackReason = `Model AI eksternal tidak dapat dihubungi (${err.message})`;
        logger.warn(`[AI RECOMMENDATION] External service unreachable (${err.message}), using local fallback`);
      }
    }

    let matchedExternalCount = 0;
    const scored = candidates.map((cat) => {
      const local = scoreCatForAdopter(adopterProfile, cat);
      const ext = externalByCatId?.get(cat.id);
      if (ext && typeof ext.match_score === 'number') {
        matchedExternalCount += 1;
        return {
          cat,
          match_score: roundScore4(ext.match_score),
          match_reasons: Array.isArray(ext.match_reasons) ? ext.match_reasons : [],
          rank_order: typeof ext.rank_order === 'number' ? ext.rank_order : null,
          score_source: 'ai_service',
          feature_snapshot: local.feature_snapshot,
        };
      }
      return {
        cat,
        rank_order: null,
        score_source: 'local_pencocokan_fallback',
        ...local,
      };
    });

    if (matchedExternalCount > 0) {
      recommendationSource = 'ai_service';
    } else if (externalByCatId && externalByCatId.size > 0) {
      fallbackReason = 'cat_id dari model AI eksternal tidak cocok dengan data kucing di database backend';
      logger.warn(
        '[AI RECOMMENDATION] External service returned cat_ids not matching local DB candidates, using local fallback'
      );
    }

    scored.sort((a, b) => {
      if (a.rank_order !== null && b.rank_order === null) return -1;
      if (a.rank_order === null && b.rank_order !== null) return 1;
      if (a.rank_order !== null && b.rank_order !== null && a.rank_order !== b.rank_order) {
        return a.rank_order - b.rank_order;
      }
      if (b.match_score !== a.match_score) return b.match_score - a.match_score;
      return String(a.cat.cat_code).localeCompare(String(b.cat.cat_code));
    });

    const ranked = scored.map((item, idx) => ({
      ...item,
      rank_order: idx + 1,
    }));

    const recommendationSourceNote = buildRecommendationSourceNote({
      matchedExternalCount,
      totalCandidates: ranked.length,
      fallbackReason,
    });

    return { scored: ranked, recommendationSource, recommendationSourceNote };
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

    const { scored, recommendationSource, recommendationSourceNote } =
      await this.computeCandidateScores(adopterProfile, candidates);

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
      recommendation_source_note: recommendationSourceNote,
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
    const matchedExternalCount = recommendations.filter((r) => r.score_source === 'ai_service').length;
    const recommendationSource =
      matchedExternalCount > 0 ? 'ai_service' : 'local_pencocokan_fallback';

    return {
      preference,
      recommendation_source: recommendationSource,
      recommendation_source_note: buildRecommendationSourceNote({
        matchedExternalCount,
        totalCandidates: recommendations.length,
      }),
      total_candidates: recommendations.length,
      recommendations,
    };
  }

  /**
   * Step 2: Create serious adoption ticket (supports direct cat_id pick or AI recommendation_id),
   * lock cat status to 'Dalam proses', and dispatch AI status-change webhook.
   */
  static async createAdoptionTicket(user, ticketInput) {
    const activePreference = await AdoptionRepository.findActivePreferenceByUserId(user.id);
    let targetCatId = ticketInput.cat_id || null;
    let recommendationId = null;

    if (ticketInput.recommendation_id) {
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
      if (!activePreference || recommendation.preference_id !== activePreference.id) {
        throw new AppError(
          'Recommendation is outdated. Please submit an adoption ticket using your latest active preferences.',
          HttpStatus.BAD_REQUEST,
          null,
          ErrorCode.SCREENING_OUTDATED
        );
      }
      if (targetCatId && targetCatId !== recommendation.cat_id) {
        throw new AppError(
          'cat_id does not match the provided recommendation_id',
          HttpStatus.BAD_REQUEST
        );
      }

      targetCatId = recommendation.cat_id;
      recommendationId = recommendation.id;
    } else if (activePreference && targetCatId) {
      const matchedRec = await AdoptionRepository.findActiveRecommendationForUserCat(
        user.id,
        targetCatId
      );
      recommendationId = matchedRec?.recommendation_id || null;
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
    const risk = evaluateAdoptionRisk(activePreference, ticketInput);

    const { ticket: created, cat } = await AdoptionRepository.createTicketAndLockCat({
      userId: user.id,
      catId: targetCatId,
      maxActiveTickets: MAX_ACTIVE_ADOPTION_TICKETS,
      generateCode: generateTicketCode,
      buildTicketPayload: (ticketCode) => ({
        ticket_code: ticketCode,
        user_id: user.id,
        cat_id: targetCatId,
        preference_id: activePreference?.id || null,
        recommendation_id: recommendationId,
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
        proposed_interview_date: ticketInput.proposed_interview_date || null,
        proposed_interview_time: ticketInput.proposed_interview_time || null,
        status: 'Menunggu Konfirmasi WA',
        is_simulated: false,
      }),
    });

    let siteSettings = null;
    try {
      siteSettings = await SiteSettingRepository.getFirst();
    } catch {
      // Skip WA URL / number lookup when site_settings query fails
    }

    const whatsappConfirmationUrl = await this.buildWhatsappConfirmationUrl(
      created,
      cat,
      siteSettings
    );
    const fullTicket = await AdoptionRepository.findTicketById(created.id);

    void enqueueWaAdminAlert({
      event: 'adoption.ticket_created',
      to: siteSettings?.adoption_whatsapp_number || siteSettings?.whatsapp_number || null,
      data: {
        ticket_code: created.ticket_code,
        applicant_name: created.applicant_name,
        whatsapp_number: created.whatsapp_number,
        city_or_address: created.city_or_address,
        cat_name: cat?.name,
        cat_code: cat?.cat_code,
        risk_level: created.risk_level,
        readiness_level: created.readiness_level,
        has_red_flag: created.has_red_flag,
        red_flag_reasons: created.red_flag_reasons,
        proposed_interview_date: created.proposed_interview_date,
        proposed_interview_time: created.proposed_interview_time,
      },
    });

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
        HttpStatus.BAD_REQUEST,
        null,
        ErrorCode.INVALID_TRANSITION
      );
    }

    await AdoptionRepository.updateTicket(ticketId, { status: 'Dibatalkan' });

    if (ticket.cat?.status === 'Dalam proses') {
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
    readinessLevel,
    sortBy = 'priority',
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
      readinessLevel,
      sortBy,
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
    void RagService.dispatchKnowledgeWebhook({
      event: 'knowledge.updated',
      source: 'cats',
      knowledgeId: updatedCat.id,
      updatedAt: updatedCat.updated_at,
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
    if (!ticket?.preference_id) return;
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
          HttpStatus.BAD_REQUEST,
          null,
          ErrorCode.INVALID_TRANSITION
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
        if (existing.cat?.status === 'Diadopsi' || existing.cat?.status === 'Tidak Tersedia') {
          throw new AppError(
            `Cat ${existing.cat?.name || existing.cat_id} is no longer available (status: ${existing.cat.status})`,
            HttpStatus.CONFLICT,
            null,
            ErrorCode.CAT_NOT_AVAILABLE
          );
        }
        if (existing.cat?.status === 'Dalam proses') {
          const otherActive = await AdoptionRepository.countOtherActiveInterviewTicketsForCat(
            existing.cat_id,
            ticketId
          );
          if (otherActive > 0) {
            throw new AppError(
              'Cat is already in an active interview process with another ticket',
              HttpStatus.CONFLICT,
              null,
              ErrorCode.CAT_NOT_AVAILABLE
            );
          }
        }
        if (existing.cat?.status !== 'Dalam proses') {
          await this.syncCatStatusFromTicket(existing.cat_id, { status: 'Dalam proses' });
        }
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
