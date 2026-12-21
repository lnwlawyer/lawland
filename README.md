# Land Law (`lawland`)

ระบบจัดเก็บและค้นหาเอกสารกฎหมายที่ดินแบบเว็บแอพ (Static HTML + ES Modules + Firebase Auth/Firestore + PWA) โฮสต์ผ่าน GitHub Pages

## โครงสร้างโปรเจกต์

- `index.html` — โครงสร้างหน้าหลักของเว็บแอพ (Login, Sidebar, Content Display, Document Viewer Dialog, Skip-link, Resource Preloads)
- `styles/main.css` — ระบบ Design Tokens หน้าหลัก รองรับธีมสีทั้งหมดและโหมดมืด (`[data-theme="dark"]`) เต็มรูปแบบ พร้อม Responsive layout
- `styles/admin.css` — ระบบสไตล์กลางสำหรับหน้าผู้ดูแลระบบที่สอดคล้องกับหน้าหลัก พร้อม Toast notification และโหมดมืด
- `src/app.mjs` — โลจิกหลักของหน้าเว็บแอพ (Firebase Auth/Firestore, การค้นหา, แคชเอกสาร, Reader workspace, การตั้งค่า)
- `src/admin-ui.mjs` — โมดูลซิงก์ธีมสีและแสดงแจ้งเตือน Toast สำหรับหน้าแอดมิน
- `menu-catalog.mjs` — โมดูลจัดการโครงสร้างเมนูและการรวมข้อมูลเมนูจาก Google Sheets กับ Firestore overrides
- `admin-documents.html`, `admin-catalog.mjs` — หน้าจัดการเอกสารสำหรับผู้ดูแลระบบ
- `admin-menus.html`, `admin-integrity.mjs` — หน้าจัดการเมนูและการตรวจสอบความครบถ้วนของข้อมูลพร้อมส่งออก CSV
- `published-documents.html`, `firebase-auth-setup.html`, `admin.html` — หน้าแสดงเอกสารเผยแพร่ หน้าตั้งค่า Auth และหน้า Redirect
- `firebase/lawland.config.mjs` — ค่าตั้งต้น Firebase project (`land-law-ea2bb`)
- `firestore/lawland.rules` — กฎความปลอดภัยของ Cloud Firestore
- `manifest.json`, `service-worker.js`, `icon-192.png`, `icon-512.png` — ไฟล์ PWA (Service Worker คงนโยบาย Network-only เพื่อไม่แคชข้อมูลเอกสารที่มีการยืนยันตัวตน)
- `tests/` — ชุดทดสอบอัตโนมัติแบบ Read-only (`node --test`) และตัวช่วย `tests/helpers/app-source.mjs`
- `emulator-tests/` — ชุดทดสอบ Firestore Rules ด้วย Firebase Emulator
- `docs/` — เอกสารสถาปัตยกรรมและแผนการย้ายระบบ

## คำสั่งที่ใช้บ่อย

ตรวจสอบไวยากรณ์ของโมดูล JavaScript ทั้งหมด:

```bash
npm run check
```

รันชุดทดสอบหลัก (ไม่ต้องติดตั้งแพ็กเกจเพิ่ม ใช้ Node.js 18+):

```bash
npm test
```

รันชุดทดสอบ Firestore Rules (ต้องติดตั้ง dependencies ด้วย `npm install` และมี Java สำหรับ Firebase Emulator):

```bash
npm run test:rules
```

## การรันทดสอบในเครื่อง (Local Development)

เนื่องจากเว็บแอพใช้ ES Modules (`type="module"`) ควรเปิดผ่าน HTTP server แทนการเปิดไฟล์ `file://` โดยตรง เช่น:

```bash
npx serve .
# หรือ
python3 -m http.server 8000
```

## การตรวจรับก่อนปล่อยขึ้นใช้งาน

โปรดตรวจสอบรายการใน `ADMIN-RELEASE-ACCEPTANCE.md` และให้แน่ใจว่า GitHub Actions (`Lawland Read-Only Tests` และ `Firestore Rules`) ผ่านทั้งหมดก่อน merge ขึ้นสาขา `main`
