// Pure KM document metadata validation & RFC-4180 CSV bulk ingestion helpers.
// Zero Firebase or DOM dependencies so all rules are unit-testable offline.

export const LEGAL_STATUSES = Object.freeze(['active', 'amended', 'repealed']);

export const LEGAL_STATUS_LABELS = Object.freeze({
  active: 'บังคับใช้อยู่',
  amended: 'แก้ไขเพิ่มเติม',
  repealed: 'ยกเลิกแล้ว',
});

export const MAX_BULK_IMPORT_BATCH = 50;

export function parseTags(input) {
  if (Array.isArray(input)) {
    return parseTags(input.join(','));
  }
  const seen = new Set();
  const result = [];
  for (const raw of String(input || '').split(/[,\n;|]+/)) {
    const tag = raw.trim();
    if (!tag || tag.length > 40) continue;
    const key = tag.toLocaleLowerCase('th');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= 10) break;
  }
  return result;
}

export function validateKmMetadata(raw = {}) {
  const errors = [];
  const fields = {};

  const docNumber = String(raw.docNumber || '').trim();
  if (docNumber) {
    if (docNumber.length > 100) errors.push('เลขที่หนังสือต้องไม่เกิน 100 ตัวอักษร');
    else fields.docNumber = docNumber;
  }

  const yearRaw = String(raw.buddhistYear ?? '').trim();
  if (yearRaw) {
    const year = Number(yearRaw);
    if (!Number.isInteger(year) || year < 2400 || year > 2700) {
      errors.push('ปี พ.ศ. ต้องเป็นตัวเลขจำนวนเต็มระหว่าง 2400–2700');
    } else {
      fields.buddhistYear = year;
    }
  }

  const statusRaw = String(raw.legalStatus || '').trim().toLowerCase();
  if (statusRaw) {
    if (!LEGAL_STATUSES.includes(statusRaw)) {
      errors.push('สถานะกฎหมายต้องเป็น active, amended หรือ repealed');
    } else {
      fields.legalStatus = statusRaw;
    }
  }

  const tags = parseTags(raw.tags);
  if (tags.length > 0) {
    fields.tags = tags;
  }

  const supersededBy = String(raw.supersededBy || '').trim();
  if (supersededBy) {
    if (supersededBy.length > 1500 || !/^https:\/\/.+/i.test(supersededBy)) {
      errors.push('ลิงก์เอกสารที่มาแทนที่ต้องขึ้นต้นด้วย https:// และไม่เกิน 1500 ตัวอักษร');
    } else {
      fields.supersededBy = supersededBy;
    }
  }

  return { ok: errors.length === 0, fields, errors };
}

export function parseBulkCsv(csvText) {
  const text = String(csvText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((v) => v.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((v) => v.trim() !== '')) rows.push(row);

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cols, index) => {
    const record = { _rowNumber: index + 2 };
    headers.forEach((header, idx) => {
      if (header) record[header] = String(cols[idx] ?? '').trim();
    });
    return record;
  });
}

export function prepareBulkImport(rows, options = {}) {
  const validCategoryIds = new Set(options.validCategoryIds || []);
  const existingUrls = new Set(Array.from(options.existingUrls || [], (u) => String(u || '').trim().toLowerCase()));
  const existingTitles = new Set(Array.from(options.existingTitles || [], (t) => String(t || '').trim().toLocaleLowerCase('th')));

  const seenUrls = new Set();
  const seenTitles = new Set();
  const validRows = [];
  const duplicateRows = [];
  const invalidRows = [];

  for (const raw of Array.isArray(rows) ? rows : []) {
    const rowNumber = raw._rowNumber || 0;
    const title = String(raw.title || '').trim();
    const category = String(raw.category || '').trim();
    const url = String(raw.url || '').trim();
    const description = String(raw.description || '').trim();
    const errors = [];

    if (!title || title.length > 180) errors.push('ชื่อเอกสารต้องมี 1–180 ตัวอักษร');
    if (!category || category.length > 100) errors.push('ต้องระบุรหัสหมวดหมู่ย่อย (category)');
    else if (validCategoryIds.size > 0 && !validCategoryIds.has(category)) errors.push('ไม่พบรหัสหมวดหมู่ย่อยในเมนูจริง: ' + category);
    if (!url || url.length > 1500 || !/^https:\/\/.+/i.test(url)) errors.push('ลิงก์ต้องขึ้นต้นด้วย https://');
    if (!description || description.length > 2000) errors.push('คำอธิบายต้องมี 1–2000 ตัวอักษร');

    const km = validateKmMetadata(raw);
    if (!km.ok) errors.push(...km.errors);

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, title, category, errors });
      continue;
    }

    const normUrl = url.toLowerCase();
    const normTitle = title.toLocaleLowerCase('th');
    if (existingUrls.has(normUrl) || seenUrls.has(normUrl)) {
      duplicateRows.push({ rowNumber, title, reason: 'ลิงก์เอกสารซ้ำ' });
      continue;
    }
    if (existingTitles.has(normTitle) || seenTitles.has(normTitle)) {
      duplicateRows.push({ rowNumber, title, reason: 'ชื่อเอกสารซ้ำ' });
      continue;
    }

    seenUrls.add(normUrl);
    seenTitles.add(normTitle);
    validRows.push({
      rowNumber,
      payload: {
        title,
        category,
        url,
        description,
        ...km.fields,
      },
    });
  }

  return {
    validRows,
    duplicateRows,
    invalidRows,
    summary: {
      total: (Array.isArray(rows) ? rows : []).length,
      valid: validRows.length,
      duplicates: duplicateRows.length,
      invalid: invalidRows.length,
    },
  };
}

export function generateBulkCsvTemplate() {
  const header = 'title,category,url,description,docNumber,buddhistYear,legalStatus,tags,supersededBy';
  const sample = '"หนังสือกรมที่ดิน แนวทางปฏิบัติการโอนมรดก","sub_example_id","https://example.com/doc.pdf","สรุปขั้นตอนและเอกสารประกอบการจดทะเบียนโอนมรดก","มท 0515.1/ว 12345","2567","active","มรดก;จดทะเบียน",""';
  return '\uFEFF' + header + '\n' + sample + '\n';
}
