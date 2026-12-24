# Trasco Express — تراسكو إكسبريس

منصة توصيل وشحن متكاملة **Full-Stack** (عميل / مندوب / إدارة) مبنية بـ **Node.js 22 + SQLite المدمجة** بدون أي مكتبات خارجية، جاهزة للنشر المباشر على **Render**.

## بنية المشروع
- `server.js` — الخادم الحقيقي والـ REST API + قاعدة بيانات SQLite + حفظ الصور على القرص
- `public/` — الواجهة الأمامية المتصلة بالسيرفر (دعم كامل للعربية RTL والإنجليزية LTR)
- `assets/` — الشعار الافتراضي وصور العرض التجريبية
- `Dockerfile` و `render.yaml` و `.dockerignore` — إعدادات النشر الجاهزة لـ **Render**
- `trial-local/` — النسخة التجريبية المستقلة القديمة (تعمل بدون سيرفر عبر `localStorage`)

## النشر على Render (ليعمل برابط عام `https://...` عند الكل)
1. افتح حسابك في [render.com](https://render.com) واضغط **New +** ← **Blueprint**.
2. اختر مستودع **trasco-express** من GitHub.
3. سيقرأ Render ملف `render.yaml` تلقائياً (`Docker` + `Health Check: /api/health` + `APP_SECRET` تلقائي).
4. أدخل قيمة قوية لـ `ADMIN_PASSWORD` (كلمة مرور الإدارة عند أول تشغيل).
5. اضغط **Apply** وانتظر 1–2 دقيقة حتى تحصل على رابطك العام `https://trasco-express.onrender.com`.

> **ملاحظة مهمة حول حفظ البيانات على المدى الطويل:**
> خطة Render المجانية تمسح الملفات المحلية عند إعادة التشغيل أو النشر الجديد. للاحتفاظ بقاعدة البيانات (`SQLite`) والصور المرفوعة بشكل دائم عند التوسع، رقّ الخطة إلى **Starter** وأضف **Persistent Disk** على `/app/data` واضبط متغير البيئة `UPLOADS_DIR=/app/data/uploads`.

## الحسابات الافتراضية (أول تشغيل)
- **الإدارة:** `admin@trasco.eg` — كلمة المرور: قيمة `ADMIN_PASSWORD` (أو `123` إذا لم تُضبط)
- **عميل (سارة):** `sara@demo.eg` / `123`
- **مندوب معتمد (محمد):** `mohamed@demo.eg` / `123`
- **مندوب قيد المراجعة (كريم):** `karim@demo.eg` / `123`

## التشغيل المحلي
```bash
node server.js
```
ثم افتح `http://localhost:3000`.
