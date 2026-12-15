# Zorbi Kids Club website

Static site for https://zorbikidsclub.com. Online booking talks directly to the
Creamy Utopia CRM (`assets/js/booking.js`); there is no backend here.

## Pages and routes

| URL | File |
|---|---|
| `/` | `index.html` |
| `/about` | `about.html` |
| `/book-now` | `book-now.html` |
| `/play-zones` | `play-zones.html` (price list, combos, add-ons) |
| `/birthday-parties` | `birthday-parties.html` |
| `/faq` | `faq.html` |
| `/contact` | `contact.html` |

`.htaccess` (Apache / cPanel) serves the clean URLs. It also 301-redirects old
URLs (`index-2.html`, `*.html`, template pages) and forces
`https://zorbikidsclub.com` without `www`. Internal links are root-relative
(`/about`), so the site must sit at the domain root.

## Run locally

```
C:\xampp\php\php.exe -S 127.0.0.1:5500 tools/dev-router.php
```

Then open http://127.0.0.1:5500. The router applies the same rules as `.htaccess`.

## Deploying

Upload everything except `.git/`, `tools/` and `README.md`. `.htaccess`
blocks those paths anyway. After the first deploy:

1. Submit `https://zorbikidsclub.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
2. Create or claim the Google Business Profile with exactly the same name, address, phone and hours as the site.
3. Check the structured data with https://search.google.com/test/rich-results.

## SEO, GEO and AEO files

- Every page's `<head>` has a title, description, canonical, Open Graph/Twitter tags and JSON-LD
  (`EntertainmentBusiness` with address, hours, prices and offers, plus `WebSite`, `BreadcrumbList`, and `FAQPage` on `/faq`).
- `robots.txt`: allows search engines and AI crawlers, and points to the sitemap.
- `sitemap.xml`: update `<lastmod>` when a page changes.
- `llms.txt`: plain-language facts for AI assistants.
- `assets/img/og-image.jpg`: 1200×630 share image.

**Keep facts in sync.** The address, phone, hours and prices appear in page text, in the JSON-LD
in each page's head, and in `llms.txt`. When one changes, update all of them.
