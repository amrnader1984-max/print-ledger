# دفتر ورشة الطباعة

تطبيق (PWA) لمتابعة ورشة الطباعة ثلاثية الأبعاد: الفواتير والمصاريف مع صورها، ومخزون الفيلامنت، والطباعات والمبيعات والأرباح.
بيشتغل على الموبايل واللاب والويب، بيتثبت بأيقونة على الشاشة الرئيسية، وبيشتغل من غير نت ويزامن لما النت يرجع.

- الواجهة: HTML/CSS/JS من غير build — بتتنشر على GitHub Pages.
- البيانات: Supabase (قاعدة بيانات + تسجيل دخول + تخزين صور الفواتير).

## الإعداد (مرة واحدة)

### 1) Supabase
1. اعمل مشروع جديد على supabase.com (الخطة المجانية كفاية).
2. **SQL Editor → New query**: الصق محتوى `supabase/schema.sql` كله واضغط **Run**.
3. **Authentication → Sign In / Providers → Email**: اقفل **Confirm email** (أسهل لتطبيق شخصي)، أو سيبه وأكّد من الإيميل أول مرة.
4. **Authentication → URL Configuration**: حط لينك الموقع (مثلًا `https://USERNAME.github.io/print-ledger/`) في **Site URL** وفي **Redirect URLs**.
5. **Project Settings → API**: انسخ **Project URL** و **anon / publishable key** وحطهم في `config.js`.

### 2) GitHub Pages
**Settings → Pages → Source: Deploy from a branch → Branch: main / (root) → Save**. بعد دقيقة الموقع يبقى على `https://USERNAME.github.io/print-ledger/`.

### 3) بعد ما تعمل حسابك
عشان محدش غيرك يعمل حساب على قاعدة بياناتك: **Authentication → Sign In / Providers → اقفل Allow new users to sign up**.
(لو عايز تضيف شريك بعدين، افتحها لحظة وهو بيسجل.)

## التثبيت على الأجهزة
- **iPhone/iPad**: افتح اللينك من Safari ← زرار المشاركة ← Add to Home Screen. (التطبيق المتثبت بيطلب تسجيل دخول مرة واحدة لأنه منفصل عن Safari.)
- **Android**: Chrome ← ⋮ ← Install app.
- **Windows/Mac**: Chrome أو Edge ← أيقونة التثبيت في شريط العنوان.

## نقل بياناتك من نسخة Claude
في النسخة القديمة: الإعدادات ← **نسخة احتياطية كاملة**. في التطبيق الجديد: الإعدادات ← **استرجاع من نسخة احتياطية**.
(صور الفواتير القديمة مش بتتنقل؛ البيانات كلها بتتنقل.)

## التحديثات
بعد أي تعديل في الكود غيّر `VERSION` في `sw.js` (مثلًا `pl-v2`) عشان الأجهزة تاخد النسخة الجديدة.

## نسخ احتياطي
البيانات على Supabase، وكمان تقدر تنزل CSV/JSON من الإعدادات في أي وقت. ملحوظة: المشاريع المجانية على Supabase بتتوقف مؤقتًا لو مااتفتحتش أسبوع — بتفتحها تاني من لوحة التحكم بضغطة، والبيانات مش بتضيع.

## الإدخال الذكي + مزامنة الشيت (مرة واحدة)
1. Supabase → SQL Editor: شغّل آخر جزء في `supabase/schema.sql` (جدول `feed_tokens`).
2. Edge Functions: انشر `supabase/functions/extract` و `supabase/functions/feed` (الأخيرة مع **Verify JWT = off**).
3. Edge Functions → Secrets: أضف `ANTHROPIC_API_KEY` (من console.anthropic.com).
