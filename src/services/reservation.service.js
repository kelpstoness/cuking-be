import crypto from 'crypto';
import { ReservationRepository } from '../repositories/reservation.repository.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { ErrorCode } from '../constants/errorCodes.js';
import { formatDateId, formatTimeWib } from '../templates/reservationEmail.template.js';
import { logger } from '../utils/logger.js';
import {
  enqueueReservationEmail,
  enqueueWaAdminAlert,
} from '../queues/notification.queue.js';

const notifyReservationEmail = ({
  reservation,
  event,
  cancelledBy = 'admin',
  whatsappUrl,
  cafeInfo,
  bookingUrl,
  contactUrl,
  supportEmail,
}) => {
  if (!reservation?.customer_email) return;
  void Promise.resolve(
    enqueueReservationEmail({
      to: reservation.customer_email,
      reservation,
      event,
      cancelledBy,
      whatsappUrl,
      cafeInfo,
      bookingUrl,
      contactUrl,
      supportEmail,
    })
  ).catch((err) => {
    logger.warn(`Reservation email dispatch error (${event}): ${err.message}`);
  });
};

export const generateReservationCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `RSV-${year}-${suffix}`;
};

export const abbreviateCustomerName = (rawName) => {
  const parts = String(rawName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '-';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
};

const formatWaNumber = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
};

export const isCatArea = (tableArea) =>
  typeof tableArea === 'string' && /cat|kucing/i.test(tableArea);

const validateCatAreaMaxGuests = ({ tableArea, guestCount, maxGuests }) => {
  if (
    isCatArea(tableArea) &&
    Number.isInteger(maxGuests) &&
    maxGuests > 0 &&
    Number(guestCount) > maxGuests
  ) {
    throw new AppError(
      `Maximum guests for Cat Area is ${maxGuests} person(s) per reservation.`,
      HttpStatus.UNPROCESSABLE_ENTITY,
      { max_guests: maxGuests, table_area: tableArea },
      ErrorCode.CAT_AREA_MAX_GUESTS_EXCEEDED
    );
  }
};

export class ReservationService {
  static async getCafeSettingsSafe() {
    let settings = null;
    try {
      settings = await SiteSettingRepository.getFirst();
    } catch {
      // Fallback safely when site_settings lookup fails
    }

    return {
      whatsappNumber: formatWaNumber(settings?.whatsapp_number),
      catAreaMaxGuests:
        settings?.cat_area_max_guests !== null && settings?.cat_area_max_guests !== undefined
          ? Number(settings.cat_area_max_guests)
          : null,
      cafeInfo: {
        address: settings?.address || null,
        googleMapsUrl: settings?.google_maps_url || null,
        openingHours: settings?.opening_hours || null,
      },
      supportEmail: settings?.email_contact || null,
      bookingUrl: `${env.FRONTEND_URL}/reservasi`,
      contactUrl: env.FRONTEND_URL,
    };
  }

  /**
   * Build pre-filled WhatsApp link to Bilik Kucing Admin based on reservation context
   * Returns null if cafe WhatsApp number is not configured in site_settings
   * @param {object} reservation
   * @param {'confirm' | 'reschedule' | 'cancelled'} [mode='confirm']
   * @param {object} [resolvedSettings]
   */
  static async buildWhatsappConfirmationUrl(
    reservation,
    mode = 'confirm',
    resolvedSettings = null
  ) {
    const settings = resolvedSettings || (await this.getCafeSettingsSafe());
    const cafeWa = settings.whatsappNumber;
    if (!cafeWa) return null;

    const formattedTime = formatTimeWib(reservation.reservation_time);
    const formattedDate = formatDateId(reservation.reservation_date);

    let message;
    if (mode === 'reschedule') {
      message = [
        `Halo Admin Bilik Kucing! Terkait reservasi saya yang sudah dikonfirmasi:`,
        `• Kode Reservasi: ${reservation.reservation_code}`,
        `• Jadwal: ${formattedDate}, ${formattedTime}`,
        `Saya ingin mengabari penyesuaian jadwal atau informasi kedatangan.`,
      ].join('\n');
    } else if (mode === 'cancelled') {
      message = [
        `Halo Admin Bilik Kucing! Saya ingin menanyakan informasi terkait pembatalan reservasi:`,
        `• Kode Reservasi: ${reservation.reservation_code}`,
        `• Nama: ${reservation.customer_name}`,
      ].join('\n');
    } else {
      message = [
        `Halo Admin Bilik Kucing! Saya ingin konfirmasi reservasi meja kafe:`,
        `• Kode Reservasi: ${reservation.reservation_code}`,
        `• Nama: ${reservation.customer_name}`,
        `• Tanggal: ${formattedDate}`,
        `• Jam: ${formattedTime}`,
        `• Jumlah Tamu: ${reservation.guest_count} orang`,
        reservation.table_area ? `• Area: ${reservation.table_area}` : null,
        reservation.special_requests ? `• Catatan: ${reservation.special_requests}` : null,
      ]
        .filter(Boolean)
        .join('\n');
    }

    return `https://wa.me/${cafeWa}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Create table reservation (supports both Guest with user_id = null and logged-in user)
   */
  static async createReservation(reservationData, currentUser = null) {
    const cafeSettings = await this.getCafeSettingsSafe();
    validateCatAreaMaxGuests({
      tableArea: reservationData.table_area,
      guestCount: reservationData.guest_count ?? 2,
      maxGuests: cafeSettings.catAreaMaxGuests,
    });

    let reservationCode = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = generateReservationCode();
      const existing = await ReservationRepository.findByCode(candidate);
      if (!existing) {
        reservationCode = candidate;
        break;
      }
    }
    if (!reservationCode) {
      throw new AppError(
        'Failed to generate unique reservation code',
        HttpStatus.SERVICE_UNAVAILABLE
      );
    }

    const created = await ReservationRepository.create({
      reservation_code: reservationCode,
      user_id: currentUser?.id || null,
      customer_name: reservationData.customer_name,
      whatsapp_number: reservationData.whatsapp_number,
      customer_email: reservationData.customer_email || currentUser?.email || null,
      reservation_date: reservationData.reservation_date,
      reservation_time: reservationData.reservation_time,
      guest_count: reservationData.guest_count ?? 2,
      table_area: reservationData.table_area || null,
      special_requests: reservationData.special_requests || null,
      status: 'Menunggu Konfirmasi',
    });

    const whatsappConfirmationUrl = await this.buildWhatsappConfirmationUrl(
      created,
      'confirm',
      cafeSettings
    );
    notifyReservationEmail({
      reservation: created,
      event: 'created',
      whatsappUrl: whatsappConfirmationUrl,
      cafeInfo: cafeSettings.cafeInfo,
      bookingUrl: cafeSettings.bookingUrl,
      contactUrl: cafeSettings.contactUrl,
      supportEmail: cafeSettings.supportEmail,
    });

    void enqueueWaAdminAlert({
      event: 'reservation.created',
      to: cafeSettings.whatsappNumber || null,
      data: {
        reservation_code: created.reservation_code,
        customer_name: created.customer_name,
        whatsapp_number: created.whatsapp_number,
        reservation_date: created.reservation_date,
        reservation_time: created.reservation_time,
        guest_count: created.guest_count,
        table_area: created.table_area,
        special_requests: created.special_requests,
      },
    });

    return {
      ...created,
      whatsapp_confirmation_url: whatsappConfirmationUrl,
    };
  }

  /**
   * Get paginated reservations (Admin sees all; user sees own via getMyReservations)
   */
  static async getReservations({
    page = 1,
    limit = 10,
    status,
    reservationDate,
    userId,
    search,
  } = {}) {
    const offset = (page - 1) * limit;
    const { reservations, total } = await ReservationRepository.findAll({
      limit,
      offset,
      status,
      reservationDate,
      userId,
      search,
    });

    return {
      reservations,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getReservationById(id) {
    const reservation = await ReservationRepository.findById(id);
    if (!reservation) {
      throw new AppError('Reservation not found', HttpStatus.NOT_FOUND);
    }
    return reservation;
  }

  static async getReservationByCode(code) {
    const reservation = await ReservationRepository.findByCode(code);
    if (!reservation) {
      throw new AppError('Reservation not found', HttpStatus.NOT_FOUND);
    }
    return {
      reservation_code: reservation.reservation_code,
      customer_name: abbreviateCustomerName(reservation.customer_name),
      reservation_date: reservation.reservation_date,
      reservation_time: reservation.reservation_time,
      guest_count: reservation.guest_count,
      table_area: reservation.table_area ?? null,
      table_number: reservation.table_number ?? null,
      status: reservation.status,
    };
  }

  /**
   * Update reservation status / table allocation (Admin only)
   */
  static async updateReservation(id, updateData, adminId = null) {
    const existing = await ReservationRepository.findById(id);
    if (!existing) {
      throw new AppError('Reservation not found', HttpStatus.NOT_FOUND);
    }

    const payload = { ...updateData };
    let cafeSettings = null;
    if (updateData.guest_count !== undefined || updateData.table_area !== undefined) {
      cafeSettings = await this.getCafeSettingsSafe();
      validateCatAreaMaxGuests({
        tableArea:
          updateData.table_area !== undefined ? updateData.table_area : existing.table_area,
        guestCount:
          updateData.guest_count !== undefined ? updateData.guest_count : existing.guest_count,
        maxGuests: cafeSettings.catAreaMaxGuests,
      });
    }

    if (updateData.status === 'Dikonfirmasi' && !existing.confirmed_at) {
      payload.confirmed_by = adminId || existing.confirmed_by;
      payload.confirmed_at = new Date().toISOString();
    }

    const updated = await ReservationRepository.update(id, payload);
    const merged = { ...existing, ...updated };

    if (updateData.status && updateData.status !== existing.status && merged.customer_email) {
      if (merged.status === 'Dikonfirmasi' || merged.status === 'Dibatalkan') {
        const settingsForEmail = cafeSettings || (await this.getCafeSettingsSafe());
        const isConfirmed = merged.status === 'Dikonfirmasi';
        const whatsappUrl = await this.buildWhatsappConfirmationUrl(
          merged,
          isConfirmed ? 'reschedule' : 'cancelled',
          settingsForEmail
        );
        notifyReservationEmail({
          reservation: merged,
          event: isConfirmed ? 'confirmed' : 'cancelled',
          cancelledBy: 'admin',
          whatsappUrl,
          cafeInfo: settingsForEmail.cafeInfo,
          bookingUrl: settingsForEmail.bookingUrl,
          contactUrl: settingsForEmail.contactUrl,
          supportEmail: settingsForEmail.supportEmail,
        });
      }
    }

    return updated;
  }

  static async cancelMyReservation(id, userId) {
    const existing = await ReservationRepository.findById(id);
    if (!existing) {
      throw new AppError('Reservation not found', HttpStatus.NOT_FOUND);
    }
    if (existing.user_id !== userId) {
      throw new AppError(
        'Forbidden: You can only cancel your own reservation',
        HttpStatus.FORBIDDEN
      );
    }
    if (!['Menunggu Konfirmasi', 'Dikonfirmasi'].includes(existing.status)) {
      throw new AppError(
        `Reservation with status "${existing.status}" can no longer be cancelled`,
        HttpStatus.BAD_REQUEST
      );
    }

    const updated = await ReservationRepository.update(id, { status: 'Dibatalkan' });
    const merged = { ...existing, ...updated };
    if (merged.customer_email) {
      const cafeSettings = await this.getCafeSettingsSafe();
      const whatsappUrl = await this.buildWhatsappConfirmationUrl(
        merged,
        'cancelled',
        cafeSettings
      );
      notifyReservationEmail({
        reservation: merged,
        event: 'cancelled',
        cancelledBy: 'user',
        whatsappUrl,
        cafeInfo: cafeSettings.cafeInfo,
        bookingUrl: cafeSettings.bookingUrl,
        contactUrl: cafeSettings.contactUrl,
        supportEmail: cafeSettings.supportEmail,
      });
    }
    return updated;
  }

  static async deleteReservation(id) {
    const existing = await ReservationRepository.findById(id);
    if (!existing) {
      throw new AppError('Reservation not found', HttpStatus.NOT_FOUND);
    }
    await ReservationRepository.delete(id);
    return true;
  }
}
