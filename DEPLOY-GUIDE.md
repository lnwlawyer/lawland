# คู่มือขึ้นใช้งานจริง (Deploy & Release) — KM Land

โปรเจกต์: `https://github.com/lnwlawyer/lawland` · Firebase Project: `land-law-ea2bb`

---

## ขั้นที่ 1: อัปโหลดโค้ดขึ้น GitHub (`main`) เพื่อเปิด GitHub Pages

แตกไฟล์ `lawland-km-release-main.zip` แล้วรันคำสั่งในโฟลเดอร์ `lawland/`:

```bash
git checkout main
git status
npm run check && npm test
git push origin main
```

ตรวจสอบที่ GitHub → **Settings → Pages** ให้ Source ชี้ไปที่ Branch `main` (`/ (root)`) จากนั้นเว็บจะพร้อมใช้งานที่:
`https://lnwlawyer.github.io/lawland/`

---

## ขั้นที่ 2: Deploy กฎความปลอดภัย Firestore (`firestore/lawland.rules`)

ติดตั้ง Firebase CLI (หากยังไม่มี) แล้วอัปเดตกฎความปลอดภัยขึ้นโปรเจกต์ `land-law-ea2bb`:

```bash
npm install -g firebase-tools
firebase login
firebase use land-law-ea2bb
firebase deploy --only firestore:rules
```

> **คอลเลกชันที่กฎรองรับครบแล้ว:** `managedDocuments`, `menuOverrides`, `publicContent/about`, `userWorkspaces/{uid}`, `knowledgeArticles` (+ `comments`), `legalQuestions`, `kmSearchTelemetry` (คอลเลกชันอื่นนอกเหนือจากนี้ถูกบล็อกอัตโนมัติ)

---

## ขั้นที่ 3: เปิด Google Sign-In และตั้งค่าสิทธิ์ผู้ดูแลระบบ (`admin: true`)

1. เปิด **Firebase Console** → โปรเจกต์ `land-law-ea2bb` → **Authentication → Settings → Authorized domains**
   - ตรวจสอบว่าเพิ่มโดเมน `lnwlawyer.github.io` แล้ว
2. เปิด **Authentication → Sign-in method** → เปิดใช้งาน **Google**
3. สร้าง Service Account Key จาก **Project Settings → Service accounts → Generate new private key** (เก็บไฟล์ `.json` ไว้ในเครื่องเท่านั้น ห้ามอัปโหลดขึ้น GitHub)
4. รันคำสั่งตั้งสิทธิ์แอดมิน:

```bash
npm install --no-save firebase-admin
export GOOGLE_APPLICATION_CREDENTIALS="./serviceAccountKey.json"
node scripts/set-admin-claim.mjs อีเมลของคุณ@gmail.com
```

5. เปิดเว็บ KM Land แล้ว **ออกจากระบบ → เข้าสู่ระบบด้วย Google ใหม่ 1 ครั้ง** เพื่อให้ Token รับสิทธิ์ `admin: true`

---

## ขั้นที่ 4: เช็กลิสต์ทดสอบหลังขึ้นใช้งานจริงบนมือถือ

- [ ] เปิดหน้าแรกบนมือถือ: แถบด้านบนไม่ซ้อนทับ ชื่อแอปแสดง **KM Land**
- [ ] กดเข้าสู่ระบบด้วยบัญชีแอดมิน: หน้า **⚙️ ตั้งค่า** แสดงป้าย **ผู้ดูแลระบบ** และเห็นแผง **🛠️ จัดการเนื้อหา & เมนู**
- [ ] ทดลองวางลิงก์ Google Drive ในฟอร์มเพิ่มเนื้อหา แล้วกด **👁️ พรีวิวก่อนบันทึก** → กดบันทึก → เปิดอ่านในหน้าต่างอ่านเอกสารในเว็บ
- [ ] ทดลองกด **แก้ไข/ลบเอกสารเดิม**, **จัดลำดับเมนูย่อย**, และแก้ไขข้อมูลในเมนู **เกี่ยวกับ**
- [ ] ทดลองล็อกอินด้วยบัญชีทั่วไป (Reader): ไม่เห็นแผงแอดมิน, อ่านเอกสาร/บันทึกโน้ต/ซิงก์คลังส่วนตัวอัตโนมัติได้ตามปกติ
