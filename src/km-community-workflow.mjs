// Phase M: Role-Based KM Workflow, In-App Notifications & 1-Click Issue Reporting
// Pure, framework-free ES module for LawLand.

export const ROLE_CAPABILITIES = Object.freeze({
  guest: Object.freeze({
    role: 'guest',
    label: 'ผู้เยี่ยมชม (ไม่ได้ล็อกอิน)',
    canRead: true,
    canComment: false,
    requiresLoginToComment: true,
    canSyncCloudWorkspace: false,
    canPublishDirectly: false,
    canSubmitDraft: false,
    canAnswerOfficial: false,
    canModerate: false,
    canAccessAdminConsole: false,
    canCreateCards: false,
  }),
  reader: Object.freeze({
    role: 'reader',
    label: 'ผู้อ่าน',
    canRead: true,
    canComment: true,
    requiresLoginToComment: false,
    canSyncCloudWorkspace: true,
    canPublishDirectly: false,
    canSubmitDraft: false,
    canAnswerOfficial: false,
    canModerate: false,
    canAccessAdminConsole: false,
    canCreateCards: false,
  }),
  contributor: Object.freeze({
    role: 'contributor',
    label: 'ผู้ร่วมงาน',
    canRead: true,
    canComment: true,
    requiresLoginToComment: false,
    canSyncCloudWorkspace: true,
    canPublishDirectly: true,
    canSubmitDraft: true,
    canAnswerOfficial: true,
    canModerate: true,
    canAccessAdminConsole: true,
    canCreateCards: true,
  }),
  admin: Object.freeze({
    role: 'admin',
    label: 'ผู้ดูแลระบบ',
    canRead: true,
    canComment: true,
    requiresLoginToComment: false,
    canSyncCloudWorkspace: true,
    canPublishDirectly: true,
    canSubmitDraft: true,
    canAnswerOfficial: true,
    canModerate: true,
    canAccessAdminConsole: true,
    canCreateCards: true,
  }),
});

/**
 * Normalizes a role string to 'guest', 'reader', 'contributor', or 'admin'.
 */
export function normalizeUserRole(role) {
  const clean = String(role || '').trim().toLowerCase();
  if (clean === 'admin' || clean === 'contributor' || clean === 'reader' || clean === 'guest') return clean;
  return 'guest';
}

/**
 * Returns capability flags for a given user role.
 */
export function getRoleCapabilities(role) {
  return ROLE_CAPABILITIES[normalizeUserRole(role)];
}

/**
 * Builds a sanitized in-app notification object.
 */
export function buildNotification({
  id = '',
  type = 'info',
  title = '',
  targetView = 'home',
  targetId = '',
  createdAt = new Date().toISOString().slice(0, 10),
  read = false,
} = {}) {
  return {
    id: String(id || 'n-' + Date.now()).slice(0, 64),
    type: String(type || 'info').slice(0, 32),
    title: String(title || '').trim().slice(0, 180),
    targetView: String(targetView || 'home').slice(0, 48),
    targetId: String(targetId || '').slice(0, 80),
    createdAt: String(createdAt || '').slice(0, 32),
    read: Boolean(read),
  };
}

/**
 * Counts unread notifications safely.
 */
export function countUnreadNotifications(list = []) {
  if (!Array.isArray(list)) return 0;
  return list.reduce((acc, item) => acc + (item && !item.read ? 1 : 0), 0);
}

/**
 * Validates a 1-click broken link or document request payload.
 */
export function validateIssueReport({ kind = 'broken_link', targetTitle = '', note = '', reporterName = '' } = {}) {
  const cleanKind = kind === 'doc_request' ? 'doc_request' : 'broken_link';
  const cleanTitle = String(targetTitle || '').trim().slice(0, 200);
  const cleanNote = String(note || '').trim().slice(0, 500);
  const cleanReporter = String(reporterName || 'ผู้ใช้งาน').trim().slice(0, 80);

  const errors = [];
  if (!cleanTitle) errors.push('กรุณาระบุชื่อเอกสารหรือเรื่องที่ต้องการแจ้ง');
  if (cleanKind === 'doc_request' && cleanTitle.length < 4) {
    errors.push('กรุณาระบุชื่อเอกสารที่ต้องการขอเพิ่มอย่างน้อย 4 ตัวอักษร');
  }
  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    payload: {
      kind: cleanKind,
      targetTitle: cleanTitle,
      note: cleanNote || (cleanKind === 'broken_link' ? 'ลิงก์เปิดไม่ได้ / ไฟล์หาย' : 'ขอเพิ่มเอกสารเข้าคลัง'),
      reporterName: cleanReporter,
      status: 'open',
    },
  };
}
