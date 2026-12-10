import { describe, it, expect } from 'vitest';
import {
  encodeAdopterVector,
  encodeCatVector,
  computeCosineSimilarity,
  evaluatePenalties,
  scoreCatForAdopter,
  evaluateAdoptionRisk,
} from '../../src/utils/adoptionMatcher.js';

describe('adoptionMatcher Unit Tests', () => {
  const idealPreference = {
    adopter_code: 'U001',
    housing_type: 'Rumah tapak',
    care_location: 'Indoor; Semi-Outdoor',
    existing_cat_count: '1-2',
    has_children: 0,
    cat_experience: 1,
    daily_alone_hours: '0-4',
    pref_friendly: 5,
    pref_energy: 2,
    pref_gender: 'Jantan',
    pref_age: 'Remaja',
  };

  const sampleCat = {
    cat_code: 'BK002',
    name: 'Spot',
    req_housing: 'Rumah tapak; Apartemen',
    req_care_area: 'Indoor; Semi-Outdoor',
    compatible_with_cats: 'Ya',
    requires_cat_companion: 'Ya',
    compatible_with_kids: 'Ya',
    req_experience: 'Pemula',
    friendliness_score: 5,
    energy_level: 'Tinggi',
    needs_regular_play: 'Ya',
    gender: 'Jantan',
    age_category: 'Remaja',
  };

  describe('15-bit Vector Encoding & Cosine Similarity', () => {
    it('should encode 15-bit binary vectors and produce ~1.0 cosine similarity for an exact match', () => {
      const vecA = encodeAdopterVector(idealPreference);
      const vecK = encodeCatVector(sampleCat);

      expect(vecA).toHaveLength(15);
      expect(vecK).toHaveLength(15);
      // Spot has needs_regular_play='Ya' -> [1,1,0], while ideal has '0-4' -> [1,0,0]
      expect(vecA).toEqual([1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0]);
      expect(vecK).toEqual([1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0]);

      const cosine = computeCosineSimilarity(vecA, vecK);
      expect(cosine).toBeGreaterThan(0.9);
      expect(cosine).toBeLessThanOrEqual(1);
    });
  });

  describe('evaluatePenalties (Dec 9 8-Rule Matrix)', () => {
    it('should return zero penalty when all conditions match', () => {
      const { totalPenalty, penaltyDetails } = evaluatePenalties(idealPreference, sampleCat);
      expect(totalPenalty).toBe(0);
      expect(penaltyDetails).toEqual([]);
    });

    it('should apply -0.50 for Kost and -0.20 for Kontrakan', () => {
      const kostRes = evaluatePenalties({ ...idealPreference, housing_type: 'Kost' }, sampleCat);
      expect(kostRes.totalPenalty).toBe(0.5);
      expect(kostRes.penaltyDetails[0].code).toBe('HOUSING_KOST');

      const kontrakanRes = evaluatePenalties(
        { ...idealPreference, housing_type: 'Kontrakan' },
        sampleCat
      );
      expect(kontrakanRes.totalPenalty).toBe(0.2);
      expect(kontrakanRes.penaltyDetails[0].code).toBe('HOUSING_KONTRAKAN');
    });

    it('should apply -0.50 kids mismatch, -0.35 cat territorial mismatch, -0.20 companion & care area mismatch, -0.35 experience mismatch, and -0.10 permanent housing mismatch', () => {
      const strictCat = {
        ...sampleCat,
        req_housing: 'Apartemen',
        req_care_area: 'Outdoor',
        compatible_with_kids: 'Tidak',
        compatible_with_cats: 'Tidak',
        req_experience: 'Berpengalaman',
      };

      const badPref = {
        ...idealPreference,
        housing_type: 'Rumah tapak', // -0.10
        care_location: 'Indoor', // -0.20
        has_children: 1, // -0.50
        existing_cat_count: '1-2', // -0.35
        cat_experience: 0, // -0.35
      };

      const res = evaluatePenalties(badPref, strictCat);
      const codes = res.penaltyDetails.map((p) => p.code);
      expect(codes).toEqual([
        'HOUSING_MISMATCH',
        'CARE_AREA_MISMATCH',
        'NOT_KID_FRIENDLY',
        'NOT_CAT_FRIENDLY',
        'EXPERIENCE_MISMATCH',
      ]);
      expect(res.totalPenalty).toBe(1); // capped at 1.0

      const companionPenalty = evaluatePenalties(
        { ...idealPreference, existing_cat_count: '0' },
        sampleCat
      );
      expect(companionPenalty.totalPenalty).toBe(0.2);
      expect(companionPenalty.penaltyDetails[0].code).toBe('REQUIRES_COMPANION');
    });

    it('should clamp raw_match_score to 0 when total penalty exceeds cosine similarity', () => {
      const scored = scoreCatForAdopter(
        {
          ...idealPreference,
          housing_type: 'Kost',
          has_children: 1,
        },
        {
          ...sampleCat,
          compatible_with_kids: 'Tidak',
        }
      );

      expect(scored.match_score).toBe(0);
      expect(Array.isArray(scored.match_reasons)).toBe(true);
      expect(scored.match_reasons.length).toBeGreaterThan(0);
    });
  });

  describe('evaluateAdoptionRisk (Red & Yellow Flags)', () => {
    const safeTicketInput = {
      financial_readiness: 'Ya',
      existing_cats_sterilized: 'Sudah',
      occupation: 'Karyawan Swasta',
      adoption_reason: 'Teman keluarga',
      readiness_level: 'Sangat siap',
    };

    it('should return Aman when Step 1 and Step 2 answers have zero flags', () => {
      const res = evaluateAdoptionRisk(idealPreference, safeTicketInput);
      expect(res.has_red_flag).toBe(false);
      expect(res.risk_level).toBe('Aman');
      expect(res.red_flag_reasons).toEqual([]);
    });

    it('should mark Yellow (Perlu Konfirmasi) for Pemula, Kontrakan, Pelajar/Freelancer/IRT/Other occupation, Free-Text reason, and Masih jauh', () => {
      const res = evaluateAdoptionRisk(
        { ...idealPreference, housing_type: 'Kontrakan', cat_experience: 0 },
        {
          ...safeTicketInput,
          occupation: 'Pelajar / Mahasiswa',
          adoption_reason: 'Ingin menemani adik belajar di rumah',
          readiness_level: 'Masih jauh',
        }
      );

      expect(res.has_red_flag).toBe(false);
      expect(res.risk_level).toBe('Perlu Konfirmasi');
      expect(res.red_flag_reasons.map((r) => r.field)).toEqual([
        'housing_type',
        'cat_experience',
        'occupation',
        'adoption_reason',
        'readiness_level',
      ]);

      const freelancerRes = evaluateAdoptionRisk(idealPreference, {
        ...safeTicketInput,
        occupation: 'Content Creator',
      });
      expect(freelancerRes.risk_level).toBe('Perlu Konfirmasi');
    });

    it('should mark Red Flag when any hard filter fails', () => {
      const res = evaluateAdoptionRisk(
        { ...idealPreference, housing_type: 'Kost', existing_cat_count: '>5' },
        {
          financial_readiness: 'Tidak',
          existing_cats_sterilized: 'Belum',
          occupation: 'Belum / Tidak Bekerja',
          adoption_reason: 'Menambah koleksi',
          readiness_level: 'Tidak Siap',
        }
      );

      expect(res.has_red_flag).toBe(true);
      expect(res.risk_level).toBe('Red Flag');
      expect(res.red_flag_reasons.filter((r) => r.level === 'red')).toHaveLength(7);
    });

    it('should evaluate Step 2 risk cleanly when preference is null (direct cat_id adoption)', () => {
      const res = evaluateAdoptionRisk(null, safeTicketInput);
      expect(res.has_red_flag).toBe(false);
      expect(res.risk_level).toBe('Aman');
      expect(res.red_flag_reasons).toEqual([]);
    });
  });
});
