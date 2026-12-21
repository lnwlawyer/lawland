#!/usr/bin/env node
/**
 * ตั้งค่าสิทธิ์ผู้ดูแลระบบ (Custom Claim: admin = true) ให้บัญชี Firebase Auth
 * วิธีใช้:
 *   export GOOGLE_APPLICATION_CREDENTIALS="/path/to/serviceAccountKey.json"
 *   node scripts/set-admin-claim.mjs admin@example.com
 */
import admin from 'firebase-admin';

const email = process.argv[2];
if (!email || !email.includes('@')) {
    console.error('กรุณาระบุอีเมลบัญชี Google ที่ต้องการตั้งเป็นแอดมิน เช่น:');
    console.error('  node scripts/set-admin-claim.mjs your-email@gmail.com');
    process.exit(1);
}

admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: 'land-law-ea2bb',
});

const user = await admin.auth().getUserByEmail(email);
await admin.auth().setCustomUserClaims(user.uid, { admin: true });
console.log(`✅ ตั้งค่าสิทธิ์ admin=true ให้ ${email} (UID: ${user.uid}) เรียบร้อยแล้ว`);
console.log('ℹ️  ให้ผู้ใช้ออกจากระบบแล้วเข้าสู่ระบบใหม่ในแอป KM Land เพื่อให้สิทธิ์มีผลทันที');
