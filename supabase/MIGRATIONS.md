# Supabase migrations — ترتيب التشغيل

## 1) تصفير قاعدة البيانات (مرة واحدة)

في **SQL Editor** شغّل:

```
supabase/reset-database.sql
```

## 2) المايجريشن بالترتيب (بعد التصفير)

| # | الملف | الوصف |
|---|--------|--------|
| 1 | `migrations/0000_profiles_schema.sql` | profiles + أدوار المشرف |
| 2 | `migrations/001_initial_schema.sql` | المخطط الرئيسي (ثنائي اللغة) |
| 3 | `migrations/004_pages_cms.sql` | هيرو الصفحات + SEO إضافي |
| 4 | `migrations/005_updated_at_triggers.sql` | triggers لـ updated_at |
| 5 | `migrations/002_seed_data.sql` | بذور أساسية (اختياري) |
| 6 | `migrations/021_admin_users.sql` | قائمة المشرفين المسموح لهم + دالة `is_admin()` |
| 7 | `migrations/022_admin_lockdown_policies.sql` | تقييد كل سياسات الكتابة على المشرفين فقط |

## 2.1) تأمين لوحة التحكم (مهم)

سياسات الكتابة القديمة كانت مفتوحة لأي حساب مسجل دخول (`auth.role() = 'authenticated'`)،
وطالما التسجيل مفتوح في Supabase فأي شخص يقدر يعمل حساب ويعدل المحتوى.

الترتيب (يُشغّل يدوياً في SQL Editor — لا تشغّل `021` و`022` معاً قبل إضافة حسابك وإلا سيفشل `022` عمداً):

1. شغّل `migrations/021_admin_users.sql`.
2. هات الـ id بتاعك: `select id, email from auth.users;`
3. ضيف نفسك: `insert into public.admin_users (user_id, note) values ('<your-user-id>', 'owner') on conflict (user_id) do nothing;`
4. شغّل `migrations/022_admin_lockdown_policies.sql` (يرفض التشغيل لو القائمة فاضية حتى لا تقفل نفسك خارج اللوحة).
5. من لوحة Supabase: Authentication → Sign In / Providers → اقفل "Allow new users to sign up".

للتحقق بعد التنفيذ: `select * from public.admin_users;` و`select tablename, policyname from pg_policies where schemaname = 'public';`

**إذا ظهر خطأ `policy already exists`:** شغّل `migrations/006_idempotent_policies.sql` ثم أكمل باقي الملفات.

**اختياري ثقيل:** `003_real_seed_data.sql` — يحذف مشاريع موجودة ويملأ بيانات كثيرة.

## لا تشغّل (قديم / متعارض)

نُقل إلى `supabase/_legacy/`:

- `0001_admin_dashboard_schema.sql` — مخطط KV قديم
- `0002_updated_at_triggers.sql` — مكرر (استبدل بـ 005)
- `seed.sql` — بذور لـ schema 0001

## CLI

```bash
supabase db push
```

أو الصق كل ملف بالترتيب في SQL Editor.
