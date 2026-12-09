import {
  SAFE_OCCUPATIONS,
  YELLOW_OCCUPATIONS,
  RED_OCCUPATION,
  STANDARD_ADOPTION_REASONS,
} from '../validations/adoption.validation.js';

const round4 = (n) => Math.round(Number(n) * 10000) / 10000;

const parseMultiLabel = (val) =>
  String(val || '')
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter(Boolean);

const thermometerVector = (score, size = 5) => {
  const clamped = Math.max(1, Math.min(size, Number(score) || 1));
  return Array.from({ length: size }, (_, idx) => (idx < clamped ? 1 : 0));
};

/**
 * Encode adopter Step-1 preferences into 15-bit binary vector matching tab `Pencocokan`:
 * [pref_ramah(5), pref_energi(2), jam_ditinggal(3), pref_gender(2), pref_umur(3)]
 */
export const encodeAdopterVector = (preference) => {
  const ramah = thermometerVector(preference.pref_friendly, 5);

  const energi = Number(preference.pref_energy) === 1 ? [1, 0] : [0, 1];

  let alone = [1, 0, 0];
  if (preference.daily_alone_hours === '5-8') alone = [0, 1, 0];
  else if (preference.daily_alone_hours === '>8') alone = [0, 0, 1];

  let gender = [1, 1];
  if (preference.pref_gender === 'Jantan') gender = [1, 0];
  else if (preference.pref_gender === 'Betina') gender = [0, 1];

  let age = [1, 1, 1];
  if (preference.pref_age === 'Kitten') age = [1, 0, 0];
  else if (preference.pref_age === 'Remaja') age = [0, 1, 0];
  else if (preference.pref_age === 'Dewasa') age = [0, 0, 1];

  return [...ramah, ...energi, ...alone, ...gender, ...age];
};

/**
 * Encode cat profile into 15-bit binary vector matching tab `Pencocokan`:
 * [skor_ramah(5), energi(2), butuh_main(3), gender(2), kategori_usia(3)]
 */
export const encodeCatVector = (cat) => {
  const ramah = thermometerVector(cat.friendliness_score, 5);
  const energi = cat.energy_level === 'Rendah' ? [1, 0] : [0, 1];
  const play = cat.needs_regular_play === 'Ya' ? [1, 1, 0] : [1, 1, 1];
  const gender = cat.gender === 'Jantan' ? [1, 0] : [0, 1];

  let age = [0, 0, 1];
  if (cat.age_category === 'Kitten') age = [1, 0, 0];
  else if (cat.age_category === 'Remaja') age = [0, 1, 0];

  return [...ramah, ...energi, ...play, ...gender, ...age];
};

/**
 * Compute Cosine Similarity of two numeric vectors in [0, 1]
 */
export const computeCosineSimilarity = (vecA, vecB) => {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < vecA.length; i += 1) {
    const a = Number(vecA[i] || 0);
    const b = Number(vecB[i] || 0);
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  if (normA === 0 || normB === 0) return 0;
  return round4(dot / (Math.sqrt(normA) * Math.sqrt(normB)));
};

/**
 * Evaluate all 8 penalty rules from tab `Pencocokan` (Dec 9 weights in 0-1 scale):
 * 1. Kost: -0.50
 * 2. ada_anak == 1 && cocok_anak == 'Tidak': -0.50
 * 3. jml_kucing != '0' && cocok_kucing == 'Tidak': -0.35
 * 4. jml_kucing == '0' && wajib_teman == 'Ya': -0.20
 * 5. pengalaman == 0 && req_pengalaman == 'Berpengalaman': -0.35
 * 6. Rumah tapak/Apartemen not in req_housing: -0.10
 * 7. care_location has zero overlap with req_care_area: -0.20
 * 8. Kontrakan: -0.20
 */
export const evaluatePenalties = (preference, cat) => {
  const penaltyDetails = [];

  if (preference.housing_type === 'Kost') {
    penaltyDetails.push({
      code: 'HOUSING_KOST',
      penalty: 0.5,
      message: 'Hunian Kost memiliki ruang terbatas dan aturan ketat terhadap hewan peliharaan.',
    });
  } else if (preference.housing_type === 'Kontrakan') {
    penaltyDetails.push({
      code: 'HOUSING_KONTRAKAN',
      penalty: 0.2,
      message: 'Hunian Kontrakan perlu konfirmasi izin pemilik rumah dan rencana bila pindah.',
    });
  } else {
    const allowedHousings = parseMultiLabel(cat.req_housing);
    if (allowedHousings.length > 0 && !allowedHousings.includes(preference.housing_type)) {
      penaltyDetails.push({
        code: 'HOUSING_MISMATCH',
        penalty: 0.1,
        message: `${cat.name} lebih disarankan untuk hunian ${cat.req_housing}.`,
      });
    }
  }

  const adopterCareAreas = parseMultiLabel(preference.care_location);
  const catCareAreas = parseMultiLabel(cat.req_care_area);
  const hasCareOverlap =
    catCareAreas.length === 0 || adopterCareAreas.some((area) => catCareAreas.includes(area));

  if (!hasCareOverlap) {
    penaltyDetails.push({
      code: 'CARE_AREA_MISMATCH',
      penalty: 0.2,
      message: `Area pemeliharaan tidak sesuai syarat ${cat.name} (${cat.req_care_area}).`,
    });
  }

  if (Number(preference.has_children) === 1 && cat.compatible_with_kids === 'Tidak') {
    penaltyDetails.push({
      code: 'NOT_KID_FRIENDLY',
      penalty: 0.5,
      message: `${cat.name} kurang cocok tinggal dengan anak di bawah umur.`,
    });
  }

  if (preference.existing_cat_count !== '0' && cat.compatible_with_cats === 'Tidak') {
    penaltyDetails.push({
      code: 'NOT_CAT_FRIENDLY',
      penalty: 0.35,
      message: `${cat.name} bersifat teritorial dan kurang cocok dengan kucing lain di rumah.`,
    });
  }

  if (preference.existing_cat_count === '0' && cat.requires_cat_companion === 'Ya') {
    penaltyDetails.push({
      code: 'REQUIRES_COMPANION',
      penalty: 0.2,
      message: `${cat.name} membutuhkan teman sesama kucing di rumah.`,
    });
  }

  if (Number(preference.cat_experience) === 0 && cat.req_experience === 'Berpengalaman') {
    penaltyDetails.push({
      code: 'EXPERIENCE_MISMATCH',
      penalty: 0.35,
      message: `${cat.name} lebih disarankan untuk adopter berpengalaman.`,
    });
  }

  const totalPenalty = round4(
    Math.min(
      1,
      penaltyDetails.reduce((acc, item) => acc + item.penalty, 0)
    )
  );

  return { totalPenalty, penaltyDetails };
};

/**
 * Score a candidate cat for an adopter preference using Cosine + Penalty rules
 * and build feature_snapshot for ai_training_pairs.
 */
export const scoreCatForAdopter = (preference, cat) => {
  const vecA = encodeAdopterVector(preference);
  const vecK = encodeCatVector(cat);
  const cosineScore = computeCosineSimilarity(vecA, vecK);
  const { totalPenalty, penaltyDetails } = evaluatePenalties(preference, cat);
  const rawMatchScore = round4(Math.max(0, cosineScore - totalPenalty));
  const finalPriorityScore = rawMatchScore;

  const positiveReasons = [];
  if (Math.abs(Number(preference.pref_friendly) - Number(cat.friendliness_score)) <= 1) {
    positiveReasons.push(`tingkat keramahan (${cat.friendliness_score}/5) sesuai keinginanmu`);
  }
  const energyMatch =
    (Number(preference.pref_energy) === 1 && cat.energy_level === 'Rendah') ||
    (Number(preference.pref_energy) === 2 && cat.energy_level === 'Tinggi');
  if (energyMatch) {
    positiveReasons.push(`energi ${cat.energy_level.toLowerCase()} selaras dengan preferensimu`);
  }
  if (preference.pref_gender === 'Tidak Ada' || preference.pref_gender === cat.gender) {
    positiveReasons.push(`kelamin ${cat.gender} sesuai preferensi`);
  }
  if (preference.pref_age === 'Tidak Ada' || preference.pref_age === cat.age_category) {
    positiveReasons.push(`kategori usia ${cat.age_category} cocok`);
  }
  if (penaltyDetails.length === 0) {
    positiveReasons.push('kondisi hunian dan kesiapan rumah memenuhi syarat');
  }

  const matchPct = Math.round(rawMatchScore * 100);
  const summaryPrefix =
    positiveReasons.length > 0
      ? `Cocok ${matchPct}% karena ${positiveReasons.join(', ')}.`
      : `Skor kecocokan ${matchPct}%.`;

  const penaltyNote =
    penaltyDetails.length > 0
      ? ` Catatan penyesuaian: ${penaltyDetails.map((p) => p.message).join(' ')}`
      : '';

  const featureSnapshot = {
    adopter_id: preference.adopter_code || null,
    tipe_hunian: preference.housing_type,
    lokasi_pemeliharaan: preference.care_location,
    jml_kucing: preference.existing_cat_count,
    ada_anak: Number(preference.has_children),
    pengalaman: Number(preference.cat_experience),
    jam_ditinggal: preference.daily_alone_hours,
    pref_ramah: Number(preference.pref_friendly),
    pref_energi: Number(preference.pref_energy),
    pref_gender: preference.pref_gender,
    pref_umur: preference.pref_age,
    kucing_id: cat.cat_code,
    req_hunian: cat.req_housing,
    req_pemeliharaan: cat.req_care_area,
    cocok_kucing: cat.compatible_with_cats,
    wajib_teman: cat.requires_cat_companion,
    cocok_anak: cat.compatible_with_kids,
    req_pengalaman: cat.req_experience,
    skor_ramah: Number(cat.friendliness_score),
    energi: cat.energy_level,
    butuh_main: cat.needs_regular_play,
    gender: cat.gender,
    kategori_usia: cat.age_category,
  };

  return {
    cosine_score: cosineScore,
    total_penalty: totalPenalty,
    raw_match_score: rawMatchScore,
    final_priority_score: finalPriorityScore,
    penalty_details: penaltyDetails,
    match_reasons: `${summaryPrefix}${penaltyNote}`.trim(),
    post_processing_note:
      penaltyDetails.length > 0 ? penaltyDetails.map((p) => p.message).join(' | ') : null,
    feature_snapshot: featureSnapshot,
  };
};

/**
 * Evaluate Red & Yellow Flags across Step-1 preferences, Step-2 answers, and recommendation penalties.
 */
export const evaluateAdoptionRisk = (preference, ticketInput, recommendation = null) => {
  const reasons = [];

  // Step 1 Red & Yellow Flags
  if (preference.housing_type === 'Kost') {
    reasons.push({
      level: 'red',
      field: 'housing_type',
      message: 'Tipe hunian Kost memicu Flag Merah (risiko aturan kos & ruang terbatas).',
    });
  } else if (preference.housing_type === 'Kontrakan') {
    reasons.push({
      level: 'yellow',
      field: 'housing_type',
      message: 'Tipe hunian Kontrakan memicu Flag Kuning (perlu konfirmasi izin pemilik & rencana pindah).',
    });
  }

  if (preference.existing_cat_count === '>5') {
    reasons.push({
      level: 'red',
      field: 'existing_cat_count',
      message: 'Jumlah kucing eksisting >5 ekor memicu Flag Merah.',
    });
  }

  if (Number(preference.cat_experience) === 0) {
    reasons.push({
      level: 'yellow',
      field: 'cat_experience',
      message: 'Pengalaman Pemula memicu Flag Kuning (perlu edukasi perawatan dasar).',
    });
  }

  // Step 2 Hard Filter Red & Yellow Flags
  if (ticketInput.financial_readiness === 'Tidak') {
    reasons.push({
      level: 'red',
      field: 'financial_readiness',
      message: 'Kesiapan biaya medis jika sakit bernilai Tidak (Flag Merah).',
    });
  }

  if (ticketInput.existing_cats_sterilized === 'Belum') {
    reasons.push({
      level: 'red',
      field: 'existing_cats_sterilized',
      message: 'Kucing peliharaan eksisting belum disteril (Flag Merah).',
    });
  }

  const occupation = String(ticketInput.occupation || '').trim();
  const normalizedOccLower = occupation.toLowerCase();
  if (
    occupation === RED_OCCUPATION ||
    normalizedOccLower === 'tidak bekerja' ||
    normalizedOccLower === 'belum bekerja'
  ) {
    reasons.push({
      level: 'red',
      field: 'occupation',
      message: `Status pekerjaan "${occupation}" memicu Flag Merah (risiko kestabilan biaya perawatan).`,
    });
  } else if (YELLOW_OCCUPATIONS.includes(occupation)) {
    reasons.push({
      level: 'yellow',
      field: 'occupation',
      message: `Pekerjaan "${occupation}" memicu Flag Kuning (konfirmasi dukungan keluarga/dana darurat).`,
    });
  } else if (!SAFE_OCCUPATIONS.includes(occupation)) {
    reasons.push({
      level: 'yellow',
      field: 'occupation',
      message: `Pekerjaan Lainnya ("${occupation}") memicu Flag Kuning untuk verifikasi admin.`,
    });
  }

  const reason = String(ticketInput.adoption_reason || '').trim();
  if (reason === 'Menambah koleksi') {
    reasons.push({
      level: 'red',
      field: 'adoption_reason',
      message: 'Alasan adopsi "Menambah koleksi" memicu Flag Merah.',
    });
  } else if (!STANDARD_ADOPTION_REASONS.includes(reason)) {
    reasons.push({
      level: 'yellow',
      field: 'adoption_reason',
      message: `Alasan adopsi Free Text ("${reason}") memicu Flag Kuning untuk tinjauan admin.`,
    });
  }

  if (ticketInput.readiness_level === 'Tidak Siap') {
    reasons.push({
      level: 'red',
      field: 'readiness_level',
      message: 'Tingkat kesiapan "Tidak Siap" memicu Flag Merah.',
    });
  } else if (ticketInput.readiness_level === 'Masih jauh') {
    reasons.push({
      level: 'yellow',
      field: 'readiness_level',
      message: 'Tingkat kesiapan "Masih jauh" memicu Flag Kuning (konfirmasi timeline kesiapan).',
    });
  }

  // Propagate non-housing penalty notes as yellow warnings if not already captured
  if (Array.isArray(recommendation?.penalty_details)) {
    for (const p of recommendation.penalty_details) {
      if (p?.code && !['HOUSING_KOST', 'HOUSING_KONTRAKAN'].includes(p.code)) {
        reasons.push({
          level: 'yellow',
          field: p.code.toLowerCase(),
          message: p.message,
        });
      }
    }
  }

  const hasRedFlag = reasons.some((r) => r.level === 'red');
  const hasYellowFlag = reasons.some((r) => r.level === 'yellow');

  let riskLevel = 'Aman';
  if (hasRedFlag) riskLevel = 'Red Flag';
  else if (hasYellowFlag) riskLevel = 'Perlu Konfirmasi';

  return {
    has_red_flag: hasRedFlag,
    risk_level: riskLevel,
    red_flag_reasons: reasons,
  };
};
