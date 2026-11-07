# Deploy Focus Party (React + Yii2) ขึ้นเซิร์ฟเวอร์รายวิชา

ทำในเครื่องที่มี repo `focus-party-backend` และส่ง SSH key ให้อาจารย์แล้ว

## 1. เอา React เข้า repo (ทำครั้งเดียว)

วางโฟลเดอร์นี้ทั้งก้อนไว้ใน repo ชื่อ `frontend/` (ไม่ต้องเอา `node_modules` มา)

```
focus-party-backend/
├── controllers/ models/ migrations/ config/ ...
├── web/          ← React จะ build มาลงที่นี่
└── frontend/     ← โฟลเดอร์นี้
```

เพิ่มบรรทัดนี้ท้าย `.gitignore` ของ repo:

```
/frontend/node_modules/
!/frontend/.env.example
```

## 2. แทน `web/.htaccess`

ก๊อป `frontend/deploy/.htaccess` ไปทับ `web/.htaccess`
(ถ้าไม่ทำ รีเฟรชหน้า `/room/5` หรือ `/garden` บนเซิร์ฟเวอร์จะขึ้น 404)

## 3. Build React

```
cd frontend
npm install
npm run build
cd ..
```

ไฟล์จะไปอยู่ที่ `web/index.html`, `web/app/`, `web/bg/`, `web/trees/`, `web/boss/`, `web/avatar/`, `web/audio/`
**ต้อง commit ไฟล์พวกนี้ด้วย** เพราะเซิร์ฟเวอร์ไม่มี Node ให้ build เอง
ทุกครั้งที่แก้ React ต้อง `npm run build` ใหม่แล้ว commit ก่อน push

`npm run build` จะต่อ API จริงให้อัตโนมัติ (ถ้ามี `frontend/.env` อย่าให้เขียนว่า `VITE_USE_MOCK=true`)

## 4. ตั้งค่า Yii สำหรับเซิร์ฟเวอร์

- `web/index.php` ตอนนี้เป็น `YII_ENV = 'dev'` และ `YII_DEBUG = true`
  บนเซิร์ฟเวอร์ควรเป็น `'prod'` และ `false` (ไม่งั้น debug toolbar โผล่ และ error จะโชว์ path ในเซิร์ฟเวอร์)
- บนเซิร์ฟเวอร์ต้องมี `.env` ของ Yii (รหัส DB ของเซิร์ฟเวอร์) — ไฟล์นี้ไม่ได้ขึ้น git ต้องถามอาจารย์ว่าสร้างยังไง
- ถาม/เช็คว่าตอน push เซิร์ฟเวอร์รัน `composer install` กับ `php yii migrate` ให้เองไหม ถ้าไม่ ต้อง ssh เข้าไปรันเอง

## 5. Push

```
git add .
git commit -m "Add React frontend build"
git push origin main
git push deploy main
```

## 6. เช็คหลัง deploy

- [ ] เปิด `http://gX.xxx.xxx` เจอหน้า Login (ไม่มีบรรทัด "Mock mode" ใต้ฟอร์ม)
- [ ] ล็อกอิน `focus_demo4` / `Focus1234` ได้
- [ ] สร้างห้อง → อีกเครื่อง (มือถือ) จอยได้ → เริ่ม → เก็บผลไม้ได้
- [ ] รีเฟรชหน้าห้อง / หน้าสวน ไม่ขึ้น 404
- [ ] ภาพพื้นหลัง ต้นไม้ บอส และเพลงโหลดครบ (กด F12 → Console ไม่มีแดง)
