# smartcon.ge

Static multi-page website for Smartcon (engineering systems, Georgia). Deployed on Vercel from `main`.

- Texts of pages: `tools/content.py` → run `python3 tools/build.py` to regenerate `index.html`, `services/*/index.html`, `sitemap.xml`.
- Styles: `assets/site.css`. Behaviour and data: `assets/site.js` — edit at the top:
  - `CONFIG` – phone, WhatsApp, email, address, form endpoint
  - `PRICE` – indicative calculator prices (GEL)
  - `PROJECTS` – completed projects (demo cards show while empty)
  - `BRANDS` – partner brands
