# دليل النشر والتشغيل الإنتاجي — منظومة NMU ERP (جامعة المنصورة الجديدة)

## 1. المتطلبات الأساسية على خادم الجامعة
- Docker Desktop / Docker Engine + Docker Compose v2
- أو خادم Windows / Linux مع Node.js 20 LTS + PostgreSQL 16 + Nginx/IIS
- شهادة SSL رسمية لنطاق الجامعة (`erp.nmu.edu.eg`) في مجلد `deploy/certs/`

## 2. التشغيل الإنتاجي الفوري بـ PostgreSQL + Docker + Nginx
1. انسخ ملف البيئة وعدّل كلمات المرور ومفتاح الجلسات:
   ```bash
   cp .env.production.example .env
   ```
2. شغّل المنظومة الكاملة (التطبيق + قاعدة PostgreSQL 16 + خادم Nginx العكسي):
   ```bash
   docker compose up -d --build
   ```
3. تهيئة البيانات المؤسسية الأساسية (الـ 26 مخزن، 13 مركز تكلفة، الشجرة المحاسبية، 10 إدارات، 5 ورديات):
   ```bash
   docker exec -it nmu-erp-app npm run db:seed
   ```

## 3. النسخ الاحتياطي اليومي الآلي (Windows Task Scheduler)
شغّل سكريبت النسخ الاحتياطي يومياً الساعة 2:00 صباحاً مع الاحتفاظ بآخر 30 يوماً:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\backup-db.ps1 -UseDockerPostgres -RetentionDays 30
```

## 4. الصلاحيات الدقيقة والأمان (RBAC & Hardening)
- إدارة الأدوار ونطاق الإدارات/الكليات والمخازن من: `/workspace/users` ← **المستخدم** ← **نطاق الصلاحيات**.
- حماية ضد تخمين كلمات المرور (Rate Limiting: 10 محاولات فاشلة / 15 دقيقة) مع سجل تدقيق (`AuditLog`) شامل لكل عمليات الدخول والإنشاء والتعديل والاعتماد والترحيل المحاسبي.
- رؤوس أمان HTTP مفعّلة افتراضياً (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) وملفات المرفقات محفوظة خارج المجلد العام وتُعرض عبر `/api/attachments/[id]`.

## 5. الربط مع الدخول الموحد (Microsoft 365 / Active Directory SSO)
أضف قيم `SSO_AZURE_TENANT_ID` و`SSO_AZURE_CLIENT_ID` و`SSO_AZURE_CLIENT_SECRET` في `.env` لربط البريد الجامعي (`@nmu.edu.eg`) بمصادقة Microsoft Entra ID.
