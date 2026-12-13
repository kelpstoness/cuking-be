import crypto from 'crypto';
import { ReservationRepository } from '../repositories/reservation.repository.js';
import { SiteSettingRepository } from '../repositories/siteSetting.repository.js';
import { AppError } from '../utils/appError.js';
import { HttpStatus } from '../constants/httpStatus.js';
import { sendReservationEmail } from '../utils/mailer.js';
import { logger } from '../utils/logger.js';

const notifyReservationEmail = ({ reservation, event, whatsappUrl }) => {
  if (!reservation?.customer_email) return;
  void Promise.resolve(
    sendReservationEmail({
      to: reservation.customer_email,
      reservation,
      event,
      whatsappUrl,
    })
  ).catch((err) => {
    logger.warn(`Reservation email dispatch error (${event}): ${err.message}`);
  });
};

export const generateReservationCode = () => {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `RSV-${year}-${suffix}`;
};

const formatWaNumber = (raw) => {
  const digits = String(raw || '6281234567890').replace(/\D/g, '');
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits || '6281234567890';
};

export class ReservationService {
  /**
   * Build pre-filled WhatsApp confirmation link to Bilik Kucing Admin
   */
  static async buildWhatsappConfirmationUrl(reservation) {
    let cafeWa = '6281234567890';
    try {
      const settings = await SiteSettingRepository.getFirst();
      if (settings?.whatsapp_number) {
        cafeWa = formatWaNumber(settings.whatsapp_number);
      }
    } catch {
      // Fallback to default number if settings lookup fails
    }

    const rawTime = String(reservation.reservation_time || '').trim();
    const formattedTime = rawTime
      ? /wib$/i.test(rawTime)
        ? rawTime
        : `${rawTime} WIB`
      : '';

    const message = [
      `Halo Admin Bilik Kucing! Saya ingin konfirmasi reservasi meja kafe:`,
      `• Kode Booking: ${reservation.reservation_code}`,
      `• Nama: ${reservation.customer_name}`,
      `• Tanggal: ${reservation.reservation_date}`,
      `• Jam: ${formattedTime}`,
      `• Jumlah Tamu: ${reservation.guest_count} orang`,
      reservation.table_area ? `• Area: ${reservation.table_area}` : null,
      reservation.special_requests ? `• Catatan: ${reservation.special_requests}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    return `https://wa.me/${cafeWa}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Create table reservation (supports both Guest with user_id = null and logged-in user)
   */
  static async createReservation(reservationData, currentUser = null) {
    let reservationCode = generateReservationCode();
    const existing = await ReservationRepository.findByCode(reservationCode);
    if (existing) {
      reservationCode = generateReservationCode();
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

    const whatsappConfirmationUrl = await this.buildWhatsappConfirmationUrl(created);
    notifyReservationEmail({
      reservation: created,
      event: 'created',
      whatsappUrl: whatsappConfirmationUrl,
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
    return reservation;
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

    if (updateData.status === 'Dikonfirmasi' && !existing.confirmed_at) {
      payload.confirmed_by = adminId || existing.confirmed_by;
      payload.confirmed_at = new Date().toISOString();
    }

    const updated = await ReservationRepository.update(id, payload);
    const merged = { ...existing, ...updated };

    if (updateData.status && updateData.status !== existing.status && merged.customer_email) {
      if (merged.status === 'Dikonfirmasi') {
        const whatsappUrl = await this.buildWhatsappConfirmationUrl(merged);
        notifyReservationEmail({ reservation: merged, event: 'confirmed', whatsappUrl });
      } else if (merged.status === 'Dibatalkan') {
        notifyReservationEmail({ reservation: merged, event: 'cancelled' });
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
    notifyReservationEmail({ reservation: { ...existing, ...updated }, event: 'cancelled' });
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
