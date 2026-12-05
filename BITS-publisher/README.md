# BITS Website

Official website and content studio of the **Bedan Information Technology Society (BITS)**, San Beda College Alabang.
React 19 + TypeScript + Vite, Supabase (Postgres, Storage, Auth), GSAP, Three.js.

```
npm install
npm run dev        # local development
npm run build      # type-check + production build (+ sitemap if SITE_URL is set)
npm run lint
```

## Routes

| Public | Admin (editors only) |
| --- | --- |
| `/` `/about` `/activities` `/events` `/news` `/news/:id` `/join` `/contact` | `/admin/login` · `/admin` (articles) · `/admin/editor[/:id]` · `/admin/events` · `/admin/recruitment` |

Old shared links `/?article=<id>` redirect to `/news/<id>`. The host must serve `index.html` for unknown paths
(config included: `public/_redirects`; on Vercel add a rewrite of `/(.*)` to `/index.html`).

## One-time Supabase setup (required)

1. **Create a project** at supabase.com, then copy *Project Settings → API → Project URL* and the **anon / publishable** key
   into `.env` (copy `.env.example`): `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Never use the `service_role` key in this app.
2. **Run the database script**: open *SQL Editor → New query*, paste all of `supabase/schema.sql`, press **Run**. It creates the
   tables, the Row Level Security policies (without these the site is NOT secured) and the public `media` image bucket.
   It is safe to run again.
3. **Enable sign-in** in *Authentication → Sign In / Providers*: *Email* (keep "Confirm email" on) and/or *Google*
   (needs a Google Cloud OAuth client; Supabase shows the callback URL to paste in). Then in *Authentication → URL Configuration*
   set the Site URL and add `http://localhost:5173/**` and your live address with `/**` under Redirect URLs.
4. **Create the first editor (once)**: sign in once at `/admin/login`, then in the SQL Editor run
   `insert into public.admins (user_id, email, name) select id, email, 'Your name' from auth.users where email = 'you@example.com';`
   Everyone after that is added inside the app (below).
5. `npm install`, then `npm run dev`.
6. *(Optional)* **Email notifications** — see "Editor access" below.

## Editor access (no more dashboard visits)

1. A new person opens `/admin/login` → **Request access**, or taps **Continue with Google**.
2. Password accounts verify their email address through Supabase's emailed link (Google accounts are already verified).
   The security policy refuses a request from an unverified address.
3. They press **Send request**. Existing editors see it under **Team** (with a red badge on the tab).
4. An editor presses **Approve** or **Decline**. Approval adds them as an editor in one step; the person's waiting
   screen updates by itself.

Editors can also be removed from the Team page (never yourself).

**Email notifications — two options, pick one (both optional).** Without either, requests still appear on the Team
page and the person is shown a ready-made email to send to the editors you list there.

*Option A — EmailJS (free, no server, no Blaze plan, about 5 minutes).*
1. Create a free account at emailjs.com → **Email Services** → add your Gmail (or other) → note the **Service ID**.
2. **Email Templates** → create a template. *To Email* = `{{to_email}}`; Subject = `BITS content studio access request: {{requester_name}}`;
   Content = `{{requester_name}} ({{requester_email}}) asked for editor access. Review it here: {{review_link}}`. Note the **Template ID**.
3. **Account → API keys** → copy the **Public Key**. Under **Security** restrict allowed domains to your site (and localhost for development).
4. Put the three values in `.env` (see `.env.example`), then rebuild/redeploy:
   `VITE_EMAILJS_SERVICE_ID`, `VITE_EMAILJS_TEMPLATE_ID`, `VITE_EMAILJS_PUBLIC_KEY`.
5. On the **Team** page, list who should be notified (defaults to the BITS contact email).

*Option B — Supabase Edge Function.* Not included. If you want server-side emails, create an Edge Function triggered by a Database
Webhook on `public.access_requests` (insert and update) that emails the rows in `public.admins`.

**Setup help.** Open `/admin/setup` in the app for the database script (with a copy button), direct links to the
right Supabase dashboard pages, and a checklist for sign-in methods and redirect addresses.

**Images and Storage.** Uploads go to Supabase Storage (resized to WebP first). If Storage isn't available (bucket missing, policies not
applied, or offline) the editor says why and embeds a small version of the image in the article instead, so you are never
blocked; the embedded route fits a couple of images per article. Run `supabase/schema.sql` for full-quality images.

**Preview.** The editor's Preview button opens the article inside the real website layout (nav, hero, footer) in its own tab,
with Desktop / Tablet / Mobile sizes, and it updates live while you type. Nothing is published.

**Google sign-in fails or comes back to the login page with an error?** The page shows the exact error. The usual causes are a
missing Redirect URL (add the address you are browsing, e.g. `http://localhost:5173/**`, under Authentication → URL Configuration)
or Google not being enabled under Sign In / Providers.

Public visitors can read **published** articles, events and recruitment settings only. Drafts, writes and uploads
require an editor, enforced by the Row Level Security policies (not just hidden in the UI).

## Managing content

- **News**: write and publish in the article editor; it appears under `/news` automatically. Deleting it removes it.
- **Events**: `/admin/events`. Nothing is generated; with no events the site says so honestly.
- **Recruitment**: `/admin/recruitment`. Status defaults to *closed*. The Apply button only appears when status is *open*
  and an `https://` form link is set.
- **Static facts** (mission, vision, activities, contact links): `src/data/org.ts`, `src/data/activities.ts`.

## Interaction systems

- **Smooth scroll (Lenis)** — `site/components/SmoothScroll.tsx`. One Lenis instance driven by GSAP's ticker, so
  ScrollTrigger, the 3D stage, the marquee and the fluid all read the same smoothed scroll. Off for reduced motion.
- **Scroll-driven 3D stage (GSAP + Three.js)** — `Stage.tsx` (ScrollTrigger timeline for the text panels) and
  `stage-scene.ts`. The logo follows one continuous spline (monotone cubic) and stays face-on; there is no easing to a
  stop between sections. Fully reversible. Falls back to a static, readable layout for reduced motion, no WebGL,
  low-end/data-saver devices, or a lost GL context. Three.js loads lazily.
- **Liquid cursor reveal** — `liquid-fluid.ts` + `LiquidReveal.tsx`. A small GPU fluid simulation (Navier–Stokes with
  vorticity and pressure projection). Your cursor stirs it and the liquid peels the page back to reveal a photograph; the
  photo changes with each hero section, scrolling stirs it too (so touch devices get it), and every inner-page header
  has the same effect. Decorative only (aria-hidden); reduced motion / no WebGL get a faint static photo.
  Tuning constants (density, vorticity, refraction, rim colour) are at the top of `liquid-fluid.ts`.
- **Section choreography (GSAP)** — `hooks/useSectionMotion.ts`: SplitText line-mask headings and ScrollTrigger batches.
- **React Bits** — `Magnet` (`site/vendor/Magnet.tsx`, MIT + Commons Clause, unmodified) on the hero buttons; the
  marquee (`Marquee.tsx`) follows React Bits' ScrollVelocity idea, rebuilt on GSAP + Lenis.

## Known limits

- Per-article social previews (Open Graph) are set client-side. Crawlers that do not run JavaScript (e.g. Facebook's)
  will show the default site card; fixing that needs prerendering or an edge function on the host.
- Legacy articles saved before this update have no `publishedAt`; their last-updated date is shown instead.
- Set `VITE_SITE_URL` at build time for canonical URLs and `sitemap.xml`.
