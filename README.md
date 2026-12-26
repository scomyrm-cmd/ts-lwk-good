# Anwal Digital · Campus OS

Public school website and editorial platform for Collège Anwal, Khénifra, built around the school news and lost-and-found workspace. French is the default interface language; Arabic uses RTL and English is also available.

The site identifies itself as an **independent demonstration** until a school administrator records official authorization in the site settings. School history, staff, contact details, clubs, achievements and events must be entered by authorized staff; no fictional school data is seeded.

## Run and verify

Node 24 or newer and npm are required. The npm lockfile is authoritative.

```sh
npm ci
npm run lint
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

Vite serves frontend assets. API functions run on Vercel. Configure the names in `.env.example` privately in Vercel. The existing private Blob store, accounts, session secret, and Gemini key are reused. No credential reset is required. Attendance mail is retired with the attendance feature.

## Public website

`/` presents the school identity, notices, news, editorial channels, events, clubs, gallery, resources and links to school services. Public collections include `/about`, `/news`, `/journal`, `/school-life`, `/clubs`, `/tv`, `/radio`, `/podcasts`, `/gallery`, `/science`, `/sports`, `/culture`, `/environment`, `/events`, `/resources`, `/virtual-tour` and `/contact`.

A publication has a stable URL such as `/journal/my-article`. Each translation can be edited independently. If a translation is missing, the available content is shown; interface labels remain in the selected language. Empty collections explicitly say that approved content has not yet been published.

## Publishing

1. Sign in at `/admin/login` with an existing administrator account.
2. Open **Actualités Anwal** in the sidebar, or visit `/editor`.
3. Choose a collection and create a draft. Enter the French, Arabic and English texts as available, a unique URL slug, category and approved public author signature.
4. Add an uploaded image, audio episode or PDF. Videos use YouTube links. Files are limited to 2.5 MB after image optimization. Images are converted to WebP and re-encoded server-side without EXIF metadata.
5. Preview the content. The text editor supports headings, bold text and lists. Campus AI can propose text, translations or summaries; its output remains an unsaved draft for human review.
6. Confirm publication rights, school authorization and consent for identifiable people before publishing. Scheduled items become visible when their publication time arrives. Expired and archived items remain private.

Teachers and student journalists can save drafts and submit their own work. Editors and website administrators can review and publish. These editorial permissions do **not** grant access to school account management. Super administrators can create additional super administrators in the Accounts tab; ordinary administrators cannot grant administrator access.

The site settings editor manages the hero, introduction, translations, contact details, official status and navigation visibility. Create school presentation pages for history, facilities, regulations, principal's message and other approved information; the same workflow manages staff profiles, clubs, events, resources, albums and announcements. Categories are entered per item and become available in public filters.

All writes use an optimistic version check. If another device saves first, refresh before retrying. Previous item versions can be restored as drafts. Publication actions and role changes appear in the editorial audit log.

## Data and privacy

A one-time migration on the first API state read permanently clears student lists, attendance records, absence email jobs, student AI conversations, student-linked activity and notification history, and class groups from the current private `state.json`. It preserves user accounts, sessions, lost-and-found reports, and the lost-and-found catalog. The old student, attendance, document scan, and absence mail endpoints return HTTP 410, and the attendance cron is removed. This migration is irreversible in the current server state; external backups and provider retention are outside the app's control.

Student lost-and-found reports are screened by Gemini on the server before saving. Optional item photos (JPEG/PNG/WebP, 320 KB source limit) are decoded and re-encoded as WebP without metadata, then screened with the report text. Unsafe reports are rejected without entering the admin queue; if screening is unavailable, submissions pause with a retry message. Clean reports await administrator review. The school photos in `public/images/anwal-*.webp` were supplied by the user with publication permission and appear on the homepage and in the gallery. Editorial content remains in the private `cms.json` object.

The public API returns only visible published/scheduled content and public site settings. It excludes draft content, internal owner IDs, revisions, roles, school records and parent contacts. Media is served only when attached to a visible publication/hero or requested by an authorized contributor. Private APIs continue to validate cookie sessions on the server. Public AI receives only published titles, summaries and site information and has no write tools.

Language/theme preferences are the only new values stored in localStorage. No school data, passwords or permissions are stored there. No service worker caches private records.

## Photographs and references

Three school photos supplied with publication permission show the courtyard and entrance. No capture dates were supplied, so the gallery does not assign event dates to them. Earlier press photos remain linked to their original publishers where shown.

Structure was informed by the school presentation, journalism, television and radio sections at the user-provided examples:
- https://elhassanedakhil.wixsite.com/clubmedia
- https://college-fetouaki.webnode.fr/
- https://collegebabi.kesug.com/ (unavailable during this work)

No reference-site branding or articles were copied.

## Deployment and limits

The existing Vite project on Vercel is used. `vercel.json` routes public/private frontend pages to the SPA and API paths to the existing server function. CSP allows only the privacy-enhanced YouTube player for embedded video. Existing deployment protection remains in force.

The sitemap contains public section URLs; publication-specific metadata is applied in the browser. Full server-rendered article metadata and automatic article sitemap entries are future SEO improvements. Audio/file uploads are intended for short episodes and small worksheets; large recordings need a dedicated upload/storage workflow. There is no streaming radio service or 360° tour engine: the radio supports on-demand episodes, and the tour section displays approved photo/page content. Unpublished school information and media must be supplied by the school.
# Super administrator assistant and found-item email

Campus AI is available to super administrators in the admin workspace. It reads the
retained account, publication, lost-and-found, and submitted-report records; it does
not reopen the deleted student register or attendance. Record changes appear as a
proposal and require an administrator to confirm before the existing server routes
validate and save them. Passwords and sessions are excluded from AI context.

The **Mark found & email reporter** action on a submitted lost report sends a
French collection notice to the reporter's current account email through EmailJS.
To reuse the former absence template, replace its entire body with
`{{found_message}}`, its subject with `{{notification_subject}}`, and its recipient
with `{{to_email}}`, then set `EMAILJS_FOUND_TEMPLATE_READY=true` in Vercel
production. Alternatively set `EMAILJS_FOUND_TEMPLATE_ID` to a separate template.
EmailJS service, public key, and private key stay in server environment variables.
Delivery status is recorded with the report; uncertain sends are never retried
automatically to avoid sending duplicates.

