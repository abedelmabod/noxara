# NOXARA Ticketing App

موقع حجز تذاكر حفلات NOXARA مبني بـ Next.js و Firebase.

## بيانات الحفلة

- اسم الحفلة: ليلة المهرجان
- الفنانين: عصام صاصا ومصطفي عناب
- المكان: نادي وفندق 6 أكتوبر للقوات المسلحة، بورسعيد
- التاريخ: الجمعة 29 مايو 2026
- فتح البوابات: 4:00 عصرا
- بداية الحفل: 8:00 مساء
- الدريس كود: بيربل أو أسود
- غير مسموح بدخول الأطفال أقل من 12 سنة
- الدفع: إنستاباي، ثم الضغط على زر واتساب وإرسال سكرين شوت الدفع على 01055383389
- رقم التحويل إنستاباي: `01010770949`
- منافذ البيع: كافيه نووك، كافيه تيفولي
- أسعار التذاكر: ريجيولر 600 جنيه، فان بيت 900 جنيه، VIP 1200 جنيه
- أقسام التصميم: Lineup للفنانين، بانر منافذ البيع، FAQ، شروط مختصرة، Footer

## التشغيل

```bash
npm install
npm run dev
```

افتح:

```text
http://localhost:3000
```

## الصفحات

- `/` حجز التذاكر، كود الخصم، أسماء الحاضرين، وزر واتساب لإرسال سكرين التحويل.
- `/login` تسجيل دخول وإنشاء حساب مع الاسم الكامل ورقم الهاتف وبيانات الدخول.
- `/profile` بروفايل المستخدم وملخص الطلبات.
- `/my-tickets` تذاكر المستخدم و QR لكل حاضر.
- `/admin` لوحة مراجعة التحويلات، الإحصائيات، البحث، CSV، والموافقة.
- `/gate` فحص QR عند البوابة ومنع استخدامه أكثر من مرة.

## Firebase

## نظام منع التزوير

- التذاكر الإلكترونية: الـ QR يتم إنشاؤه من الموقع بعد موافقة الأدمن، ويتم فحصه مرة واحدة عند البوابة.
- التذاكر الورقية: السريال يكون مطبوعا على التذكرة بشكل عشوائي، والأدمن يرفعه في `serials` بدون ربطه بفئة.
- عند البوابة يوجد مساران منفصلان: فحص QR إلكتروني، أو فحص سريال تذكرة ورقية.
- السريال الورقي لا يحتاج QR إلكتروني. لو موجود في قاعدة البيانات وغير مستخدم، يتم قبوله وتحويله إلى `used`.

## Collections المطلوبة

- `users`: بيانات الحساب، الاسم الكامل، رقم الهاتف، البريد.
- `orders`: طلبات الحجز.
- `tickets`: QR منفصل لكل حاضر بعد موافقة الأدمن.
- `serials`: السريالات العشوائية المطبوعة على التذاكر الورقية.
- `roles`: صلاحيات الأدمن والبوابة.

املأ `.env.local`:

```text
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=

NEXT_PUBLIC_ADMIN_EMAILS=admin@noxara.com
NEXT_PUBLIC_GATE_EMAILS=gate@noxara.com
```

فعل من Firebase Console:

- Authentication: Email/Password
- Firestore Database
- Storage اختياري فقط لو هترجع لرفع إثبات الدفع داخل الموقع لاحقا

## أدوار الأمان

الواجهة تستخدم `NEXT_PUBLIC_ADMIN_EMAILS` و `NEXT_PUBLIC_GATE_EMAILS` للعرض، لكن قواعد Firebase تعتمد على collection اسمها `roles`.

أضف مستندات مثل:

```text
roles/{adminUserUid} => { role: "admin" }
roles/{gateUserUid} => { role: "gate" }
```

ثم انشر:

- `firestore.rules`
- `storage.rules` اختياري لو استخدمت Storage

## الكوبونات

الكوبونات الحالية في `src/lib/tickets.js`:

- `NOXARA10`
- `CREW15`
- `VIP100`

## التحقق

```bash
npm run lint
npm run build
```
