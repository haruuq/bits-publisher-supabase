// Generates dist/sitemap.xml after `vite build` when SITE_URL (or VITE_SITE_URL) is set.
// Article URLs are not listed because they live in the database; static routes only.
import { writeFileSync, existsSync } from "node:fs";

const site = (process.env.SITE_URL || process.env.VITE_SITE_URL || "").replace(/\/$/, "");
if (!site) {
  console.log("sitemap: SITE_URL not set, skipping sitemap.xml");
  process.exit(0);
}
if (!existsSync("dist")) process.exit(0);
const routes = ["/", "/about", "/activities", "/events", "/news", "/join", "/contact"];
const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes
  .map((r) => `  <url><loc>${site}${r}</loc></url>`)
  .join("\n")}\n</urlset>\n`;
writeFileSync("dist/sitemap.xml", xml);
writeFileSync("dist/robots.txt", `User-agent: *\nAllow: /\nDisallow: /admin\n\nSitemap: ${site}/sitemap.xml\n`);
console.log(`sitemap: wrote dist/sitemap.xml for ${site}`);
