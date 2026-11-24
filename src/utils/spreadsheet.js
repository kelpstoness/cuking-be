import * as XLSX from 'xlsx';
import { AppError } from './appError.js';
import { HttpStatus } from '../constants/httpStatus.js';

/**
 * Parse an uploaded Excel (.xlsx/.xls) or CSV (.csv) buffer into an array of row objects.
 * Normalizes header keys to lowercase snake_case-friendly trimmed strings.
 * @param {Buffer} buffer
 * @returns {Array<Record<string, any>>}
 */
export const parseSpreadsheetBuffer = (buffer) => {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new AppError('Spreadsheet file buffer is required', HttpStatus.BAD_REQUEST);
  }

  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  } catch {
    throw new AppError(
      'Unable to parse spreadsheet file. Please upload a valid .xlsx, .xls, or .csv file.',
      HttpStatus.BAD_REQUEST
    );
  }

  const firstSheetName = workbook.SheetNames?.[0];
  if (!firstSheetName) {
    throw new AppError('Spreadsheet file contains no sheets', HttpStatus.BAD_REQUEST);
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

  if (!rawRows || rawRows.length === 0) {
    throw new AppError('Spreadsheet file is empty (no data rows found)', HttpStatus.BAD_REQUEST);
  }

  return rawRows.map((row) => {
    const normalized = {};
    for (const [key, value] of Object.entries(row)) {
      const cleanKey = String(key).trim().toLowerCase().replace(/\s+/g, '_');
      normalized[cleanKey] = typeof value === 'string' ? value.trim() : value;
    }
    return normalized;
  });
};

/**
 * Parse a cell value into an array of URL strings.
 * Supports JSON array string, comma-separated, or semicolon-separated URLs.
 * @param {any} value
 * @returns {string[]}
 */
export const parseUrlListCell = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }

  const str = String(value).trim();
  if (!str) return [];

  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to delimiter split
    }
  }

  return str
    .split(/[;,]/)
    .map((v) => v.trim())
    .filter(Boolean);
};

/**
 * Format a spreadsheet date cell (Date instance, Excel serial, or string) into YYYY-MM-DD
 * @param {any} value
 * @returns {string}
 */
export const parseDateCell = (value) => {
  if (!value) return '';

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }

  const parsedDate = new Date(str);
  if (!Number.isNaN(parsedDate.getTime())) {
    const year = parsedDate.getFullYear();
    const month = String(parsedDate.getMonth() + 1).padStart(2, '0');
    const day = String(parsedDate.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  return str;
};

/**
 * Parse a boolean cell ('true', 'ya', '1', 'yes', 'aktif' => true; 'false', 'tidak', '0', 'no' => false)
 * @param {any} value
 * @param {boolean} [defaultValue=true]
 * @returns {boolean}
 */
export const parseBooleanCell = (value, defaultValue = true) => {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  const normalized = String(value).trim().toLowerCase();
  if (['true', '1', 'ya', 'yes', 'aktif', 'tersedia'].includes(normalized)) return true;
  if (['false', '0', 'tidak', 'no', 'nonaktif', 'habis'].includes(normalized)) return false;
  return defaultValue;
};

/**
 * Generate a downloadable Excel (.xlsx) or CSV (.csv) template buffer with headers and sample rows
 * @param {object} options
 * @param {string} options.sheetName
 * @param {string} options.fileNameBase
 * @param {Array<Record<string, any>>} options.sampleRows
 * @param {'xlsx'|'csv'} [options.format='xlsx']
 * @returns {{ buffer: Buffer, contentType: string, fileName: string }}
 */
export const generateSpreadsheetTemplate = ({
  sheetName = 'Template',
  fileNameBase = 'template',
  sampleRows = [],
  format = 'xlsx',
}) => {
  const normalizedFormat = String(format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

  if (normalizedFormat === 'csv') {
    const csvString = XLSX.utils.sheet_to_csv(worksheet);
    return {
      buffer: Buffer.from(csvString, 'utf-8'),
      contentType: 'text/csv; charset=utf-8',
      fileName: `${fileNameBase}.csv`,
    };
  }

  const xlsxBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  return {
    buffer: xlsxBuffer,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    fileName: `${fileNameBase}.xlsx`,
  };
};
