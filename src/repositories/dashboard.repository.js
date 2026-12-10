import { db } from '../config/database.js';

export class DashboardRepository {
  /**
   * Aggregated KPI counts for Admin Dashboard in one call.
   */
  static async getSummary() {
    const [catRow, adoptionRow, reservationRow, feedbackRow, userRow] = await Promise.all([
      db('cats')
        .select(
          db.raw('COUNT(*)::int as total'),
          db.raw(
            "COUNT(*) FILTER (WHERE status = 'Tersedia' AND deceased_date IS NULL)::int as available"
          ),
          db.raw(
            "COUNT(*) FILTER (WHERE status = 'Dalam proses' AND deceased_date IS NULL)::int as in_process"
          ),
          db.raw("COUNT(*) FILTER (WHERE status = 'Diadopsi')::int as adopted"),
          db.raw("COUNT(*) FILTER (WHERE status = 'Tidak Tersedia')::int as unavailable")
        )
        .first(),
      db('adoption_tickets')
        .select(
          db.raw('COUNT(*)::int as total_tickets'),
          db.raw("COUNT(*) FILTER (WHERE status = 'Menunggu Konfirmasi WA')::int as pending_wa"),
          db.raw(
            "COUNT(*) FILTER (WHERE status = 'Jadwal Wawancara Disepakati')::int as scheduled"
          ),
          db.raw("COUNT(*) FILTER (WHERE status = 'Wawancara Selesai')::int as interview_done"),
          db.raw("COUNT(*) FILTER (WHERE status = 'Disetujui (Diadopsi)')::int as approved"),
          db.raw(
            "COUNT(*) FILTER (WHERE has_red_flag = true AND status IN ('Menunggu Konfirmasi WA', 'Jadwal Wawancara Disepakati', 'Wawancara Selesai'))::int as red_flag_active"
          )
        )
        .first(),
      db('reservations')
        .select(
          db.raw('COUNT(*)::int as total'),
          db.raw("COUNT(*) FILTER (WHERE status = 'Menunggu Konfirmasi')::int as pending"),
          db.raw("COUNT(*) FILTER (WHERE status = 'Dikonfirmasi')::int as confirmed"),
          db.raw(
            "COUNT(*) FILTER (WHERE reservation_date = CURRENT_DATE AND status IN ('Menunggu Konfirmasi', 'Dikonfirmasi'))::int as today"
          )
        )
        .first(),
      db('feedbacks')
        .select(
          db.raw('COUNT(*)::int as total'),
          db.raw('COALESCE(ROUND(AVG(rating)::numeric, 2), 0) as average_rating'),
          db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Positif')::int as positive"),
          db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Netral')::int as neutral"),
          db.raw("COUNT(*) FILTER (WHERE sentiment_label = 'Negatif')::int as negative")
        )
        .first(),
      db('users')
        .select(
          db.raw('COUNT(*)::int as total'),
          db.raw('COUNT(*) FILTER (WHERE is_email_verified = true)::int as verified'),
          db.raw("COUNT(*) FILTER (WHERE role = 'admin')::int as admins")
        )
        .first(),
    ]);

    return {
      cats: {
        total: Number(catRow?.total || 0),
        available: Number(catRow?.available || 0),
        in_process: Number(catRow?.in_process || 0),
        adopted: Number(catRow?.adopted || 0),
        unavailable: Number(catRow?.unavailable || 0),
      },
      adoptions: {
        total_tickets: Number(adoptionRow?.total_tickets || 0),
        pending_wa: Number(adoptionRow?.pending_wa || 0),
        scheduled: Number(adoptionRow?.scheduled || 0),
        interview_done: Number(adoptionRow?.interview_done || 0),
        approved: Number(adoptionRow?.approved || 0),
        red_flag_active: Number(adoptionRow?.red_flag_active || 0),
      },
      reservations: {
        total: Number(reservationRow?.total || 0),
        pending: Number(reservationRow?.pending || 0),
        confirmed: Number(reservationRow?.confirmed || 0),
        today: Number(reservationRow?.today || 0),
      },
      feedbacks: {
        total: Number(feedbackRow?.total || 0),
        average_rating: Number(feedbackRow?.average_rating || 0),
        positive: Number(feedbackRow?.positive || 0),
        neutral: Number(feedbackRow?.neutral || 0),
        negative: Number(feedbackRow?.negative || 0),
      },
      users: {
        total: Number(userRow?.total || 0),
        verified: Number(userRow?.verified || 0),
        admins: Number(userRow?.admins || 0),
      },
    };
  }
}
