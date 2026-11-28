# معماری rozetext

این ریپو یک مدل داده دارد و چهار بخش که روی آن کار می‌کنند:

1. **داشبورد** — Next.js (App Router)، فارسی RTL؛ آمار پیج، محتوا، آنالایزر، بنچمارک، زمان‌بندی، مخاطب و تنظیمات تلگرام.
2. **پایپ‌لاین داده** — اسکریپت‌های Node + Playwright که از اینستاگرام و Meta Business Suite داده می‌گیرند و در `data/` می‌نویسند.
3. **ربات تلگرام** — اجرای اسکیل‌ها از تلگرام و ارسال در گروه، به‌همراه مینی‌اپ.
4. **اسکیل‌های پیج** — لحن، فرمت، جمع‌آوری، شکار محتوا و دایرکت.

سایت عمومی مدیاکیت و یک سرور جدا در این ریپو نیستند. تا ساخته شدنشان، تنها رابط، داشبورد است.

## اصول

- Node 22+ و ES module. اسکریپت‌ها و ربات بیلد ندارند؛ داشبورد `next build` دارد.
- داده در JSON و CSV؛ نوشتن اتمیک (`*.tmp` سپس rename)؛ git تاریخچه را نگه می‌دارد.
- هر عدد یک منبع و یک تاریخ دارد. عدد ساختگی، تخمینی یا بی‌تاریخ ممنوع.
- کلیدها فقط در `.env`؛ فهرست نام‌ها در `.env.example`. هیچ کلیدی در خروجی داشبورد یا ریپو نیست.
- یک مخزن داده: `data/`. داشبورد و اسکریپت‌ها از همین می‌خوانند؛ مخزن دوم ساخته نمی‌شود.
- کار مرورگری دو مسیر دارد: اسکریپت (Playwright روی پروفایل‌های Chrome) یا browse (کروم خود کاربر). یک اجرا بین دو مسیر جابه‌جا نمی‌شود.

## ساختار

```
rozetext-framework-2/
├─ AGENTS.md                      قوانین ریپو
├─ package.json                   مرکز دستورها؛ تنها dependency: playwright-core
├─ .env.example                   نام متغیرها
├─ bot/
│  ├─ index.mjs                   ربات تلگرام؛ دکمهٔ اسکیل‌ها → opencode run
│  ├─ skills.mjs                  منبع نام و راهنمای اسکیل‌ها
│  ├─ miniapp.mjs                 سرور مینی‌اپ + تونل cloudflared
│  └─ miniapp/                    صفحهٔ استاتیک مینی‌اپ
├─ dashboard/
│  ├─ app/                        routeهای Next و API
│  ├─ src/                        کامپوننت‌ها، viewها، lib، snapshot.json
│  ├─ public/                     فونت‌ها، پس‌زمینه‌های ثابت و پوشهٔ محلی ویدیوهای محتوا ساز (gitignore)
│  ├─ DESIGN.md                   جهت بصری
│  └─ DELIVERY-GATE.md            وضعیت تحویل و شکاف‌های شناخته‌شده
├─ data/                          تنها مخزن داده
│  ├─ insights-account.json       آمار پیج از داشبورد اینستاگرام
│  ├─ main-database/reels_database.json   دیتابیس آنالایزر (ویرایش فقط از UI/API)
│  ├─ benchmark-accounts/         رجیستری اکانت‌های بنچمارک
│  ├─ content-hunt/               صف کاندیدها، مدل امتیاز، پلن‌ها، state
│  ├─ hunted-candidates/<date>/   خروجی هر ران شکار
│  ├─ exports/                    آخرین snapshot قابل استفادهٔ داشبورد
│  ├─ runs/<date>/                آرشیو هر جمع‌آوری (dashboard + meta-suite)
│  └─ reports/                    گزارش‌های تولیدشده
├─ docs/ARCHITECTURE.md           همین سند
├─ scripts/                       جمع‌آوری، ساخت snapshot، شکار، پلن، دایرکت
├─ runtime/                       gitignore: پروفایل Chrome، اسکرین‌شات، state، وضعیت
└─ .opencode/skills/              اسکیل پیج و زیرمهارت‌ها
```

## جریان داده

```
اینستاگرام / Meta Business Suite
        │  scripts/*.mjs (Playwright) یا browse
        ▼
data/runs/<date>/{dashboard,meta-suite}
        │  scripts/sync-latest-run.mjs  (جدیدترین ران)
        ▼
data/exports
        │  scripts/build-dashboard-data.mjs
        ▼
dashboard/src/data/snapshot.json ──> داشبورد (صفحه‌ها و /api/snapshot)

data/main-database/reels_database.json <──> /api/reels (آنالایزر)

BeatAPI + رجیستری بنچمارک ──> شکار محتوا ──> data/content-hunt/plans/<date>.json ──> صفحهٔ زمان‌بندی
```

- جمع‌آوری روزانه در `data/runs/<date>/` می‌نشیند. قدم ناموفق جای خالی‌اش با دادهٔ ران قدیمی پر نمی‌شود.
- `sync-latest-run.mjs` جدیدترین پوشه را روی `data/exports` می‌نویسد. `data/exports` را دستی ویرایش نکن؛ از ران بساز.
- دکمهٔ به‌روزرسانی هدر داشبورد همان `sync-latest-run.mjs` + `build-dashboard-data.mjs` را اجرا می‌کند (`/api/refresh`). خودش به اینستاگرام نمی‌رود.

## داشبورد

مسیرها:

| مسیر | صفحه |
|---|---|
| `/` | مرور کلی: KPIها، ویو، فالو، پست‌های اخیر، ساعت‌های فعال |
| `/content` | جدول پست‌های اکسپورت‌شده |
| `/content/analyzer` | آنالایزر ریل‌ها: ویرایش، ایمپورت CSV/JSON، گزارش |
| `/content/benchmark` | اکانت‌های بنچمارک و بررسی استایل |
| `/content/creator` | محتوا ساز: پست PNG، ویدیو با پس‌زمینهٔ خام، ۱۰ انیمیشن متن و خروجی MP4 |
| `/content/schedule` | پلن‌های تولید محتوا و پنجره‌های انتشار |
| `/audience` | مخاطب: سن، جنسیت، شهر، کشور |
| `/settings/telegram` | گروه‌های ربات و ارسال |

API، همه زیر `dashboard/app/api`:

| مسیر | کار |
|---|---|
| `GET /api/snapshot` | snapshot فعلی |
| `POST /api/refresh` | جدیدترین ران → `exports` → snapshot |
| `GET, POST /api/reels` | خواندن/نوشتن `reels_database.json` (نوشتن اتمیک) |
| `GET /api/benchmark` | رجیستری بنچمارک |
| `GET /api/hunted` | کاندیدهای شکار برای یک تاریخ |
| `GET /api/schedule` | پلن‌های زمان‌بندی |
| `GET /api/plan` | یک پلن روزانه |
| `POST /api/plans` | ساخت پلن با `scripts/plan-content.mjs` |
| `POST /api/clip` | ساخت کلیپ از صدا و کاور |
| `GET /api/telegram`, `POST /api/telegram/send` | وضعیت ربات/گروه‌ها و ارسال به گروه |
| `GET, POST /api/telegram/bot` | وضعیت پروسهٔ ربات، روشن و خاموش کردن |
| `GET /api/telegram/log` | گزارش زندهٔ اجرا و سشن |
| `POST /api/telegram/test` | پیام تست به چت مجاز |

داشبورد نسبت به پوشهٔ خودش `../data` را می‌خواند؛ پس `next dev` و `next start` باید از `dashboard/` اجرا شوند (دستورهای ریشه همین کار را می‌کنند). دادهٔ صفحه‌ها از `src/data/snapshot.json` می‌آید که با `npm run dashboard:data` از `data/exports` ساخته می‌شود.

## دستورها

| دستور | کار |
|---|---|
| `rozetext.cmd` (دابل‌کلیک) | اجرای داشبورد و باز کردن مرورگر وقتی پاسخ داد |
| `npm run dashboard:dev` | داشبورد روی `localhost:3000` |
| `npm run dashboard:build` | بیلد production داشبورد |
| `npm run dashboard:data` | ساخت snapshot از `data/exports` |
| `npm run dashboard:collect` | خواندن آمار داشبورد اینستاگرام → `data/insights-account.json` |
| `npm run data:collect [-- --full]` | جمع‌آوری روزانه: آمار، پست‌ها، اینسایت، مخاطب، جدول محتوا؛ `--full` هفت بازهٔ زمانی را هم می‌گیرد |
| `npm run meta:export` / `meta:insights` / `meta:audience` / `meta:ranges` / `meta:content` | یک اکسپورت مشخص از Meta Business Suite |
| `npm run login` / `login:collect` / `session:import` | سشن پیج / سشن کلکتور / ایمپورت سشن |
| `npm run benchmark:hunt` | بررسی و کشف اکانت بنچمارک با کلکتور |
| `npm run reels:content [-- --account=hunt --apply]` | پر کردن `content` ریل‌ها از فریم‌ها |
| `npm run plan:content` | ساخت پلن از صف شکار |
| `npm run creator:videos` | دانلود ۳۰ پس‌زمینهٔ عمودی Pexels با API (`PEXELS_API_KEY`؛ صدور کلید جدید فعلاً متوقف است) |
| `npm run creator:import` | برش و ذخیرهٔ ویدیوهای `runtime/pexels-videos.json` در پوشهٔ محتوا ساز |
| `npm run direct:admin -- --scan\|--send\|--inspect=<id>\|--profile=<handle>` | اسکن، ارسال تأییدشده، خواندن یک گفتگو، پروفایل |
| `npm run bot` | ربات تلگرام + مینی‌اپ |

## مدل داده

- `insights-account.json`: `source`, `fetched_at`, `ranges.{7,14,30,90}.{timeframe_days,fetched_at,ready,parsed,raw}`.
- `runs/<date>/manifest.json`: `date`, `started_at`, `full`, `steps[{name,code,at}]`, `files{dashboard[],meta_suite[]}`, `finished_at`. کد صفر موفق، غیرصفر ناموفق.
- `reels_database.json`: `active_account` + `accounts.<name>.items.<reelCode>`. هر آیتم `url`, `date`, `caption`, `content`, `prediction`, `last_stats{views,followers,share,save}`, و فلگ‌های `is_flopped`, `is_new`, `is_updated`. فیلد جاافتاده در `dashboard/src/lib/reels.ts` مقدار پیش‌فرض می‌گیرد.
- `benchmark_accounts.json`: `meta` + `accounts[]` با `handle`, شمارنده‌ها, `verified`, `style_match`, `avatar_base64`.
- `content-hunt`: `candidates.json` (`meta`, `items`), `plans/<date>.json` (`slots`), `model.json`, `state.json`. خروجی هر ران در `hunted-candidates/<date>/candidates.json`.
- `exports/`: `content-table.csv/json`، `ranges/*`، `audience/*`، `insights/*`.

## ربات تلگرام

- یک پروسه Node، بدون dependency: `npm run bot`. روشن و خاموش کردنش از صفحهٔ تلگرام داشبورد است (`/api/telegram/bot`).
- PID در `runtime/telegram-bot.json` و لاگ پروسه در `runtime/telegram-bot.log` است. خاموش کردن، پروسهٔ مینی‌اپ و تونل را هم می‌بندد.
- رویدادهای اجرا در `runtime/telegram-events.jsonl` نوشته می‌شوند؛ هر رویداد `at`, `session`, `kind`, `text` دارد. صفحهٔ تلگرام با `GET /api/telegram/log` هر ۱.۵ ثانیه آن‌ها را می‌خواند و آخرین سشن OpenCode را نشان می‌دهد.
- «ارسال پیام تست» با توکن ربات به `TELEGRAM_ALLOWED_CHAT_ID` پیام می‌فرستد (`/api/telegram/test`).
- هر اسکیل یک دکمه است؛ دکمه فقط اسکیل را انتخاب می‌کند، پیام بعدی با آن اسکیل اجرا می‌شود.
- اجرا با `opencode-cli run --session <id> --auto --format json` در ریشهٔ ریپو؛ سشن همان سشن دسکتاپ است.
- فقط یک chat id مجاز است (`TELEGRAM_ALLOWED_CHAT_ID`). خالی باشد، ربات id را چاپ می‌کند و اجرا نمی‌کند.
- گروه‌ها در `runtime/telegram-groups.json` ثبت می‌شوند و صفحهٔ تلگرام داشبورد از همان فهرست عکس/ویدیو/متن می‌فرستد. در گروه هم فقط پیام مالک اجرا می‌شود.
- `--auto` یعنی ابزارها بدون تأیید اجرا می‌شوند. ربات را فقط روی ماشین خودت و با allowlist نگه دار.
- مینی‌اپ استاتیک روی `MINIAPP_PORT` (پیش‌فرض 8787) سرو می‌شود؛ ربات در استارت با `cloudflared` یک تونل `trycloudflare.com` می‌گیرد. آدرس هر ری‌استارت عوض می‌شود.
- انتخاب اسکیل در مینی‌اپ یک دیپ‌لینک است (`t.me/<bot>?start=sk_<name>`)، نه فراخوانی سرور. هیچ کلیدی داخل صفحه نیست.

## اسکیل‌ها

- `rozetext` — هویت پیج، قواعد و مسیریابی.
- `rozetext-login` — سشن پیج.
- `rozetext-data-collect-account-login` — سشن کلکتور.
- `rozetext-dashboard-data` — آمار داشبورد اینستاگرام.
- `rozetext-meta-suite` — اکسپورت‌های Meta Business Suite.
- `rozetext-data` — جمع‌آوری روزانهٔ کامل.
- `rozetext-hunt-benchmark-accounts` — رجیستری بنچمارک.
- `rozetext-content-hunt` — شکار متن، امتیاز، کپشن.
- `rozetext-planner` — چیدمان در پنجره‌های فعال.
- `rozetext-database-updator` — پر کردن `content` ریل‌ها.
- `rozetext-direct-admin` — دایرکت.

قواعد مسیر browse برای همهٔ این‌ها در `.opencode/skills/rozetext/BROWSE-MODE.md` است.

## دیپلوی

- کانفیگ دیپلوی (Docker، CI یا سرویس) در ریپو نیست.
- داشبورد: `npm run dashboard:build` و سپس `next start` از `dashboard/`. پوشهٔ `data/` باید کنار `dashboard/` باشد، چون APIها `../data` را می‌خوانند.
- به‌روزرسانی داده روی سرور: دکمهٔ refresh داشبورد، یا `npm run data:collect` روی ماشینی که سشن اینستاگرام دارد.
- سایت عمومی: ساخته نشده؛ در این ریپو کدی ندارد.

## وضعیت فعلی

آخرین به‌روزرسانی: 2026-11-27.

| بخش | وضعیت | یادداشت |
|---|---|---|
| قواعد، env، اسکلت | انجام‌شده | 2026-11-12 |
| پایپ‌لاین داده و داشبورد آماری | انجام‌شده | ران‌ها: 2026-11-12 و 2026-11-13 |
| آنالایزر ریل‌ها | انجام‌شده | 515 ریل در حساب Default |
| بنچمارک، شکار محتوا، پلنر | انجام‌شده | 169 اکانت بنچمارک؛ آخرین پلن 2026-11-14 |
| صفحهٔ زمان‌بندی و کریتیو | انجام‌شده | مود ویدیو، ۱۰ انیمیشن و خروجی MP4؛ ۴۸ ویدیو (۳۰ طبیعت + ۱۸ عاشقانهٔ استوک) از سایت Pexels ایمپورت شد |
| تنظیمات و ارسال تلگرام | انجام‌شده | شامل روشن/خاموش، پیام تست و گزارش زنده |
| دو مسیر مرورگری (script/browse) | انجام‌شده | انتخابگر تب‌های general/requests هنوز در اجرای واقعی آزمایش نشده |
| سایت عمومی مدیاکیت | ساخته نشده | |
| ویرایش مدیاکیت و آمار دستی | ساخته نشده | |
| دادهٔ تازه | کهنه | آخرین ران جمع‌آوری 2026-11-13 |

## تصمیم‌های ردشده

- **دیتابیس**: حجم داده صدها رکورد است، نه میلیون؛ JSON + git کافی است.
- **CMS**: مدیاکیت یک فایل JSON است؛ فرم داشبورد همان را می‌نویسد.
- **اسکرپینگ اختصاصی**: BeatAPI پوشش می‌دهد؛ نگهداری پروکسی و لاگین ارزشش را ندارد.
- **حساب جدا برای خواندن‌های پرخطر**: کلکتور در پروفایل خودش می‌ماند؛ صفحه هرگز آن کارها را انجام نمی‌دهد.
