# Educon WhatsApp Gateway (open-wa)

خدمة Node صغيرة تستخدم `@open-wa/wa-automate` لإرسال إيصالات الكاشير على واتساب
عبر رقمك الشخصي (واتساب ويب) — بدون حساب Meta Business ولا بطاقة ائتمان.

الباك‑إند (Python) يرسل طلب HTTP لهذه الخدمة، والواجهة تطلب من الباك‑إند عند
الضغط على "واتساب سحابي" أو تلقائيًا بعد كل إيصال.

## كيف تعمل
- تستخدم مكتبة open-wa للاتصال بواتساب ويب بنفس رقمك.
- عند أول تشغيل تظهر "QR" في الـ Logs — امسحها بواتساب الجوال لتسجيل الدخول.
- الجلسة تُحفظ محليًا داخل مجلد الجلسة، فتبقى بعد السكون (spin-down)،
  لكنها تُفقد عند إعادة النشر (redeploy) فيعاد مسح الـ QR مرة واحدة.

## النشر على Render (مجانًا)
1. في لوحة Render أنشئ **Web Service** جديد (وليس Static).
2. اربط نفس المستودع `system-kotop`.
3. اختر **Root Directory = `whatsapp-gateway`**.
4. Build Command: `npm install`
5. Start Command: `node index.js`
6. إصدار Node: 18+ (من إعدادات Environment).
7. أضف متغيرات البيئة:
   - `WHATSAPP_GATEWAY_TOKEN` — أي سر قوي (مثال: سلسلة عشوائية طويلة).
   - `WHATSAPP_SESSION_ID` — اختياري (افتراضي `educon`).
   - `PORT` — يضعه Render تلقائيًا؛ لا تضبطه يدويًا.
8. انشر ثم افتح **Logs** وامسح الـ QR الذي يظهر هناك بواتساب الجوال
   (القائمة ← الأجهزة المرتبطة ← ربط جهاز). بعد "whatsapp ready" أصبح جاهزًا.
9. لإبقائه مستيقظًا أضفه في UptimeRobot على رابط `/health` كل 5 دقائق
   (مثل الباك‑إند).

> ملاحظة: تشغيل Chromium على خطة Render المجانية (512MB) قد يكون ضيقًا.
> إن فشل التشغيل جرّب رفع الخطة أو تقليل `--disable-dev-shm-usage`.
> استخدام رقم شخصي مع أتمتة واتساب ويب يخالف شروط واتساب جزئيًا؛
> للإنتاج الرسمي استخدم Meta Cloud API (يحتاج حساب Business).

## متغيرات البيئة الأخرى (مطلوبة في الخدمات الأخرى)

### باك‑إند (Render backend)
- `WHATSAPP_ENABLED=true`
- `WHATSAPP_GATEWAY_URL=https://<gateway>.onrender.com`
- `WHATSAPP_GATEWAY_TOKEN=<نفس السر أعلاه>`

### فرونت‑إند (Cloudflare Pages)
- `VITE_WHATSAPP_CLOUD_ENABLED=true`

## اختبار سريع
بعد النشر والـ QR:
```bash
curl -X POST https://<gateway>.onrender.com/send \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"to":"201000000000","message":"مرحبًا من Educon"}'
```
ثم من الواجهة اضغط "واتساب سحابي" على أي إيصال.
