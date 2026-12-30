# دليل النشر والنقل المستقل لقاعدة بيانات MySQL — منظومة NMU ERP (جامعة المنصورة الجديدة)

هذا الدليل يوضح كيفية تشغيل المنظومة بقاعدة بيانات **MySQL خاصة بكم 100%** على خادم الجامعة (أو جهازك المحلي) بعيداً عن Railway، ونقل كل البيانات في دقائق بدون أي فقدان.

---

## 1. تصدير نسخة MySQL كاملة (.sql) من النظام بضغطة واحدة
في أي وقت، افتحي داخل المنظومة:
- **الأدوات (Tools)** ← **تحميل نسخة MySQL (.sql)** أو **إعدادات النظام** ← **تحميل نسخة MySQL كاملة (.sql — الجداول + كل البيانات)**
- أو مباشرة عبر الرابط (بعد تسجيل الدخول كآدمن): `/api/system/export-mysql`

سيتم تحميل ملف `nmu_erp_mysql_backup_YYYY-MM-DD.sql` يحتوي على:
- إنشاء قاعدة البيانات `nmu_erp` بترميز `utf8mb4`
- هيكل كل الجداول الـ 56 (`CREATE TABLE`)
- كل البيانات الحية (الموظفون، الحسابات، سجل النشاط، الإجازات، الأذونات، المخازن، الشجرة المحاسبية...)

---

## 2. مراجعة البيانات محلياً على جهازك (MySQL Workbench أو XAMPP / phpMyAdmin)
1. افتحي **phpMyAdmin** (في XAMPP) أو **MySQL Workbench**.
2. اضغطي **Import (استيراد)** واختاري ملف `nmu_erp_mysql_backup_YYYY-MM-DD.sql` واضغطي **Go / Execute**.
3. ستظهر قاعدة البيانات **`nmu_erp`** كاملة بكل الـ 56 جدول والبيانات جاهزة للمراجعة والتعديل والاستعلامات.
4. لو أردتِ تشغيل التطبيق محلياً مع MySQL على جهازك:
   - انسخي `.env.example` إلى `.env` وعدّلي:
     ```env
     DATABASE_URL="mysql://root:PASSWORD@localhost:3306/nmu_erp"
     ```
   - شغّلي:
     ```bash
     node prisma/prepare-pg-client.mjs
     npx prisma generate
     npm run dev
     ```

---

## 3. النقل والتشغيل المستقل على سيرفر الجامعة (Docker + MySQL 8.4 + phpMyAdmin + Nginx)
بدون أي اعتماد على Railway نهائياً:

1. انسخي المشروع إلى سيرفر الجامعة ثم جهّزي ملف البيئة:
   ```bash
   cp .env.production.example .env
   ```
   *(عدّلي `MYSQL_PASSWORD` و `MYSQL_ROOT_PASSWORD` و `SESSION_SECRET` بكلمات مرور قوية)*

2. شغّلي المنظومة الكاملة (التطبيق + **MySQL 8.4** + **phpMyAdmin** + **Nginx**) بأمر واحد:
   ```bash
   docker compose up -d --build
   ```

3. استوردي ملف النسخة الاحتياطية `nmu_erp_mysql_backup_YYYY-MM-DD.sql` لقاعدة بيانات السيرفر بأي من الطريقتين:
   - **من المتصفح عبر phpMyAdmin:** افتحي `http://SERVER_IP:8080` → سجلي دخول بحساب `nmu_erp` (أو `root`) → تبويب **Import** → اختاري ملف `.sql`.
   - **أو من سطر الأوامر:**
     ```bash
     docker exec -i nmu-erp-mysql mysql -u root -p nmu_erp < nmu_erp_mysql_backup_YYYY-MM-DD.sql
     ```

4. الموقع سيكون شغالاً على `http://SERVER_IP:3000` (أو عبر Nginx على المنفذ `80/443`)، ولوحة مراجعة قاعدة البيانات **phpMyAdmin** على `http://SERVER_IP:8080`، ويمكن الاتصال مباشرة من **MySQL Workbench** على المنفذ `3306`.

---

## 4. النسخ الاحتياطي اليومي الآلي على سيرفر الجامعة (Windows Task Scheduler)
شغّلي سكريبت النسخ الاحتياطي يومياً الساعة 2:00 صباحاً (يحتفظ بآخر 30 يوماً + يضغط المرفقات `.uploads`):
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-db.ps1 -UseDockerMysql -MysqlPassword "YOUR_PASSWORD" -RetentionDays 30
```
أو مع MySQL المحلي / XAMPP (بدون Docker):
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-db.ps1 -MysqlUser root -MysqlPassword "" -MysqlDatabase nmu_erp -RetentionDays 30
```
