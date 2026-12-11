import { Router } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { q } from "../db.js";
import { proxyPhotoUrl } from "../photoProxy.js";

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INDEX_PATH = path.join(__dirname, "..", "..", "client", "dist", "index.html");
const BASE_URL = process.env.PUBLIC_URL || "https://www.mboppishop.com";

// Cache CDN (edge Vercel) : le HTML SEO est public et identique pour tous les
// visiteurs. s-maxage=60 -> la plupart des ouvertures sont servies par l'edge
// sans réveiller la fonction serverless (démarrage à froid) ; les URLs produits
// ne changent pas (id série), un délai de 60 s est donc sans risque.
const HTML_CACHE = "public, s-maxage=60, stale-while-revalidate=300";

function sendHtml(res, html) {
  if (html) {
    res.set("Cache-Control", HTML_CACHE);
    res.vary("Accept");
    return res.type("html").send(html);
  }
  res.status(500).send("Erreur serveur");
}

let htmlCache = null;
let htmlCacheAt = 0;
const TTL = 30 * 1000;

async function loadIndexHtml() {
  if (htmlCache && Date.now() - htmlCacheAt < TTL) return htmlCache;
  const raw = fs.existsSync(INDEX_PATH) ? fs.readFileSync(INDEX_PATH, "utf8") : null;
  htmlCache = raw;
  htmlCacheAt = Date.now();
  return raw;
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function injectHead(html, { title, description, canonical, ogImage, ogType = "website" }) {
  if (!html) return null;
  const safe = (v) => escapeHtml(v).replace(/\s+/g, " ");
  const t = safe(title);
  const d = safe(description);
  const c = safe(canonical);
  const img = safe(ogImage);
  let out = html;
  out = out.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${t}</title>`);
  const setMeta = (selector, contentAttr, value) => {
    const esc = String(value).replace(/\s+/g, " ");
    const re = new RegExp(`<meta[^>]*${selector}[^>]*>`, "i");
    if (re.test(out)) {
      out = out.replace(re, (tag) => {
        if (tag.includes(`${contentAttr}=`)) {
          return tag.replace(new RegExp(`(${contentAttr}=")[^"]*(")`), `$1${esc}$2`);
        }
        return tag.replace(/(\/?>$)/, ` ${contentAttr}="${esc}"$1`);
      });
    } else {
      out = out.replace(/<\/head>/, () => `<meta ${selector} ${contentAttr}="${esc}" />\n</head>`);
    }
  };
  setMeta('name="description"', "content", d);
  setMeta('property="og:title"', "content", t);
  setMeta('property="og:description"', "content", d);
  setMeta('property="og:url"', "content", c);
  setMeta('property="og:type"', "content", ogType);
  setMeta('name="twitter:title"', "content", t);
  setMeta('name="twitter:description"', "content", d);
  setMeta('name="twitter:card"', "content", "summary_large_image");
  if (img) {
    setMeta('property="og:image"', "content", img);
    setMeta('name="twitter:image"', "content", img);
  }
  out = out.replace(/<link rel="canonical"[^>]*>/, () => `<link rel="canonical" href="${c}" />`);
  if (!/rel="canonical"/i.test(out)) {
    out = out.replace(/<\/head>/, () => `<link rel="canonical" href="${c}" />\n</head>`);
  }
  return out;
}

function injectJsonLd(html, jsonLd) {
  if (!html) return null;
  const payload = JSON.stringify(jsonLd).replace(/[<>&\u2028\u2029]/g, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  const script = `<script type="application/ld+json" data-ssr="1">\n${payload}\n</script>`;
  return html.replace(/<\/head>/, () => `${script}\n</head>`);
}

const notFoundHtml = `<!doctype html>
<html lang="fr"><head><meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1.0"/>
<title>Produit introuvable — MboppiShop</title>
<meta name="robots" content="noindex, nofollow"/>
<link rel="canonical" href="${BASE_URL}/"/>
</head><body style="font-family:system-ui,sans-serif;text-align:center;padding:40px">
<h1>Produit introuvable</h1>
<p>Le produit que vous cherchez n'existe plus.</p>
<p><a href="${BASE_URL}/">Retour au marché MboppiShop</a></p>
</body></html>`;

function parsePhotos(raw, fallback) {
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        const urls = arr
          .map((x) => {
            if (typeof x === "string") return x;
            // Nouveau format {thumb, medium, large} / ancien {thumb, full}.
            return x?.large || x?.medium || x?.full || x?.thumb || x?.url || null;
          })
          .filter(Boolean);
        if (urls.length) return urls;
      }
    } catch {
      /* ignore */
    }
  }
  return fallback ? [fallback] : [];
}

const OG_DEFAULT = `${BASE_URL}/share-logo.jpg`;

function originOf(req) {
  const proto = req.get("x-forwarded-proto");
  const host = req.get("host");
  if (proto && host) return `${proto}://${host}`;
  return BASE_URL;
}

function absImageOf(image, origin = BASE_URL) {
  const proxied = proxyPhotoUrl(image);
  if (!proxied || /^data:/.test(proxied)) return OG_DEFAULT;
  if (/^https?:/.test(proxied)) return proxied;
  return `${origin}${proxied}`;
}

router.get("/", async (req, res) => {
  try {
    const products =
      (await q(
        `SELECT p.id, p.name, p.price, p.currency, p.image, u.name AS shop_name,
              COALESCE(s.n, 0) AS sold
       FROM products p
       JOIN users u ON u.id = p.shop_id
       LEFT JOIN (SELECT product_id, SUM(quantity) FILTER (WHERE status = 'delivered') AS n
                  FROM sales GROUP BY product_id) s ON s.product_id = p.id
       WHERE p.quantity > 0
         AND NOT EXISTS (SELECT 1 FROM flash_promotions fp WHERE fp.product_id = p.id AND fp.ends_at > now())
       ORDER BY COALESCE(s.n, 0) DESC, p.created_at DESC
       LIMIT 12`
      )) || [];
    const title = "MboppiShop — Boutiques, vendeurs et offres du moment";
    const canonical = `${originOf(req)}/`;
    const descText =
      "MboppiShop, le marché de votre quartier en ligne : produits des boutiques, créations des créateurs, vente avec commissions, commande avec livraison et paiement mobile.";

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "MboppiShop",
      url: canonical,
      description: descText,
      potentialAction: {
        "@type": "SearchAction",
        target: `${BASE_URL}/?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    };
    if (products.length) {
      jsonLd.mainEntity = {
        "@type": "ItemList",
        itemListElement: products.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.name,
          url: `${BASE_URL}/produit/${p.id}`,
          image: p.image
            ? absImageOf(p.image, originOf(req))
            : undefined,
          offers: {
            "@type": "Offer",
            price: String(Number(p.price || 0)),
            priceCurrency: (p.currency || "XAF").toUpperCase(),
          },
        })),
      };
    }

    let html = await loadIndexHtml();
    // Aperçu Open Graph : le logo MboppiShop (et non la photo d'un produit)
    html = injectHead(html, { title, description: descText, canonical, ogImage: OG_DEFAULT });
    html = injectJsonLd(html, jsonLd);
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title}</title>
<meta name="description" content="${descText}"/><link rel="canonical" href="${canonical}"/>
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head>
<body><h1>${title}</h1><p>${descText}</p>
<ul>${products.map((p) => `<li><a href="${BASE_URL}/produit/${p.id}">${p.name}</a></li>`).join("")}</ul>
</body></html>`
        );
    }
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

// /produit/:id (partage) et /acheter/:id (lien vendeur) partagent le même
// aperçu Open Graph : la photo du produit.
router.get(["/produit/:id", "/acheter/:id"], async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [p] = await q(
      `SELECT p.name, p.description, p.price, p.currency, p.image, p.photos,
              u.name AS shop_name, u.location AS shop_location, u.country AS shop_country, u.verified AS shop_verified,
              fp.promo_price AS flash_price, fp.ends_at AS flash_ends_at
       FROM products p JOIN users u ON u.id = p.shop_id
       LEFT JOIN flash_promotions fp ON fp.product_id = p.id AND fp.ends_at > now()
       WHERE p.id = $1`,
      [id]
    );
    if (!p) return res.status(404).type("html").send(notFoundHtml);
    const images = parsePhotos(p.photos, p.image);
    const image = images[0] || "";
    const absImage = absImageOf(image, originOf(req));
    const description = (p.description || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 155);
    const shopLine = p.shop_name ? ` chez ${p.shop_name}` : "";
    const price = p.flash_price != null ? Number(p.flash_price) : Number(p.price);
    const title = `${p.name}${shopLine} — MboppiShop`;
    const canonical = `${originOf(req)}/produit/${id}`;
    const descText =
      description || `${p.name} disponible sur MboppiShop. Commandez en ligne ou par WhatsApp.`;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: absImage,
      description: descText,
      url: canonical,
      offers: {
        "@type": "Offer",
        price: String(price),
        priceCurrency: (p.currency || "XAF").toUpperCase(),
        availability: "https://schema.org/InStock",
        url: canonical,
        ...(p.flash_ends_at ? { priceValidUntil: String(p.flash_ends_at).slice(0, 10) } : {}),
      },
      seller: p.shop_name ? { "@type": "Organization", name: p.shop_name } : undefined,
    };
    if (p.shop_verified) jsonLd.brand = { "@type": "Brand", name: p.shop_name };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "product",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title.replace(/</g, "")}</title>${Object.entries(
            {
              description: descText,
              "og:title": title,
              "og:description": descText,
              "og:url": canonical,
              "og:image": absImage,
              "og:type": "product",
            }
          )
            .map(([k, v]) =>
              k.startsWith("og:")
                ? `<meta property="${k}" content="${v.replace(/"/g, "&quot;")}"/>`
                : `<meta name="${k}" content="${v.replace(/"/g, "&quot;")}"/>`
            )
            .join(
              ""
            )}<script type="application/ld+json">${JSON.stringify(jsonLd)}</script></head><body><h1>${title.replace(/</g, "")}</h1><p>${descText.replace(/</g, "")}</p><p><a href="${canonical}">Voir le produit</a></p></body></html>`
        );
    }
    sendHtml(res, html);
  } catch (err) {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

router.get("/tunnel/:slug", async (req, res, next) => {
  const slug = String(req.params.slug || "").toLowerCase();
  if (slug === "creer") return next();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return res.status(404).type("html").send(notFoundHtml);
  }
  try {
    const [funnel] = await q(
      `SELECT f.slug, f.title, f.content, p.image AS share_image, p.photos AS share_photos
         FROM sales_funnels f
         LEFT JOIN LATERAL (
           SELECT p.image, p.photos
             FROM products p
            WHERE p.shop_id = f.owner_id
              AND p.id = ANY(f.product_ids)
              AND (p.quantity > 0 OR p.is_digital IS TRUE)
              AND NOT EXISTS (
                SELECT 1 FROM flash_promotions fp
                 WHERE fp.product_id = p.id AND fp.ends_at > now()
              )
            ORDER BY array_position(f.product_ids, p.id)
            LIMIT 1
         ) p ON TRUE
        WHERE f.slug = $1 AND f.is_published = TRUE`,
      [slug]
    );
    if (!funnel) {
      return res.status(404).type("html").send(
        `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><meta name="robots" content="noindex,nofollow"/><title>Tunnel introuvable | MboppiShop</title></head><body><h1>Tunnel introuvable</h1></body></html>`
      );
    }

    const content = funnel.content || {};
    const title = `${content.title || funnel.title} | MboppiShop`;
    const description = String(content.subtitle || funnel.title)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 180);
    const canonical = `${originOf(req)}/tunnel/${funnel.slug}`;
    const shareImage = absImageOf(
      parsePhotos(funnel.share_photos, funnel.share_image)[0],
      originOf(req)
    );
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: content.title || funnel.title,
      description,
      url: canonical,
      isPartOf: { "@type": "WebSite", name: "MboppiShop", url: BASE_URL },
    };
    const html = injectJsonLd(
      injectHead(await loadIndexHtml(), {
        title,
        description,
        canonical,
        ogImage: shareImage,
      }),
      jsonLd
    );
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"/><link rel="canonical" href="${escapeHtml(canonical)}"/></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></body></html>`
        );
    }
    sendHtml(res, html);
  } catch (error) {
    console.error("Sales funnel SEO error:", error);
    res.status(500).type("html").send("Erreur serveur");
  }
});

// /formations/:id — aperçu de partage d'une formation (produit digital) :
// même logique que /produit/:id mais canonical sur le parcours formations.
router.get("/formations/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [p] = await q(
      `SELECT p.name, p.description, p.price, p.currency, p.image, p.photos,
              u.name AS shop_name, u.verified AS shop_verified,
              fp.promo_price AS flash_price
       FROM products p JOIN users u ON u.id = p.shop_id
       LEFT JOIN flash_promotions fp ON fp.product_id = p.id AND fp.ends_at > now()
       WHERE p.id = $1`,
      [id]
    );
    if (!p) return res.status(404).type("html").send(notFoundHtml);
    const images = parsePhotos(p.photos, p.image);
    const absImage = absImageOf(images[0] || "", originOf(req));
    const description = (p.description || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 155);
    const title = `${p.name} — Formation en ligne | MboppiShop`;
    const canonical = `${originOf(req)}/formations/${id}`;
    const descText =
      description || `${p.name}, une formation en ligne disponible sur MboppiShop.`;
    const price = p.flash_price != null ? Number(p.flash_price) : Number(p.price || 0);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: absImage,
      description: descText,
      url: canonical,
      offers: {
        "@type": "Offer",
        price: String(price),
        priceCurrency: (p.currency || "XAF").toUpperCase(),
        availability: "https://schema.org/InStock",
        url: canonical,
      },
      seller: p.shop_name ? { "@type": "Organization", name: p.shop_name } : undefined,
    };
    if (p.shop_verified) jsonLd.brand = { "@type": "Brand", name: p.shop_name };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "product",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${escapeHtml(
            title
          )}</title><meta name="description" content="${escapeHtml(
            descText
          )}"/><link rel="canonical" href="${canonical}"/><script type="application/ld+json">${JSON.stringify(
            jsonLd
          )}</script></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(
            descText
          )}</p><p><a href="${canonical}">Voir la formation</a></p></body></html>`
        );
    }
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

// /f/:id — page de vente du tunnel « formation flash ». Canonical sur /f/:id
// (le parcours commercial, distinct de la fiche /produit/:id).
router.get("/f/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [p] = await q(
      `SELECT p.name, p.description, p.funnel_headline, p.price, p.currency, p.image, p.photos,
              u.name AS shop_name, u.verified AS shop_verified
       FROM products p JOIN users u ON u.id = p.shop_id
       WHERE p.id = $1 AND p.funnel_enabled = TRUE`,
      [id]
    );
    if (!p) return res.status(404).type("html").send(notFoundHtml);
    const images = parsePhotos(p.photos, p.image);
    const absImage = absImageOf(images[0] || "", originOf(req));
    const description = (p.funnel_headline || p.description || "")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 155);
    const title = `${p.name} — Offre limitée | MboppiShop`;
    const canonical = `${originOf(req)}/f/${id}`;
    const descText =
      description || `${p.name} : formation en ligne à durée limitée sur MboppiShop.`;
    const price = Number(p.price || 0);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: p.name,
      image: absImage,
      description: descText,
      url: canonical,
      offers: {
        "@type": "Offer",
        price: String(price),
        priceCurrency: (p.currency || "XAF").toUpperCase(),
        availability: "https://schema.org/InStock",
        url: canonical,
      },
      seller: p.shop_name ? { "@type": "Organization", name: p.shop_name } : undefined,
    };
    if (p.shop_verified) jsonLd.brand = { "@type": "Brand", name: p.shop_name };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "product",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${escapeHtml(
            title
          )}</title><meta name="description" content="${escapeHtml(
            descText
          )}"/><link rel="canonical" href="${canonical}"/><script type="application/ld+json">${JSON.stringify(
            jsonLd
          )}</script></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(
            descText
          )}</p><p><a href="${canonical}">Voir la formation</a></p></body></html>`
        );
    }
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

router.get("/boutique/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [shop] = await q(
      `SELECT id, name, location, country, verified,
              (SELECT COUNT(*) FROM products p WHERE p.shop_id = users.id
                      AND NOT EXISTS (SELECT 1 FROM flash_promotions fp WHERE fp.product_id = p.id AND fp.ends_at > now())) AS product_count,
              (SELECT image FROM products p WHERE p.shop_id = users.id AND image IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM flash_promotions fp WHERE fp.product_id = p.id AND fp.ends_at > now())
               ORDER BY p.created_at DESC LIMIT 1) AS sample_image
       FROM users WHERE id = $1 AND role IN ('shop', 'creator')`,
      [id]
    );
    if (!shop) return res.status(404).type("html").send(notFoundHtml);
    const title = `${shop.name}${shop.location ? ` — Boutique à ${shop.location}` : ""} | MboppiShop`;
    const canonical = `${originOf(req)}/boutique/${id}`;
    const count = Number(shop.product_count || 0);
    const descText =
      `${shop.name} est une boutique sur MboppiShop${shop.location ? `, située à ${shop.location}${shop.country ? ` (${shop.country})` : ""}` : ""}. ${count} produit${count > 1 ? "s" : ""} disponible${count > 1 ? "s" : ""}. Commandez en ligne ou par WhatsApp.`.slice(
        0,
        155
      );
    const image = shop.sample_image || "";
    const absImage = absImageOf(image, originOf(req));

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Store",
      name: shop.name,
      url: canonical,
      image: absImage || undefined,
      description: descText,
      ...(shop.location
        ? {
            address: {
              "@type": "PostalAddress",
              addressLocality: shop.location,
              addressCountry: shop.country || undefined,
            },
          }
        : {}),
    };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "website",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html)
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title}</title><meta name="description" content="${descText}"/></head><body><h1>${title}</h1></body></html>`
        );
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

router.get("/createur/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [shop] = await q(
      `SELECT id, name, location, country, verified,
              (SELECT COUNT(*) FROM products p WHERE p.shop_id = users.id AND p.quantity > 0
                      AND NOT EXISTS (SELECT 1 FROM flash_promotions fp WHERE fp.product_id = p.id AND fp.ends_at > now())) AS product_count,
              (SELECT image FROM products p WHERE p.shop_id = users.id AND p.quantity > 0 AND image IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM flash_promotions fp WHERE fp.product_id = p.id AND fp.ends_at > now())
               ORDER BY p.created_at DESC LIMIT 1) AS sample_image
       FROM users WHERE id = $1 AND role = 'creator'`,
      [id]
    );
    if (!shop) return res.status(404).type("html").send(notFoundHtml);
    const title = `${shop.name}${shop.location ? ` — Créateur à ${shop.location}` : ""} | MboppiShop`;
    const canonical = `${originOf(req)}/createur/${id}`;
    const count = Number(shop.product_count || 0);
    const descText =
      `${shop.name} est un créateur sur MboppiShop${shop.location ? `, situé à ${shop.location}${shop.country ? ` (${shop.country})` : ""}` : ""}. ${count} création${count > 1 ? "s" : ""} exposée${count > 1 ? "s" : ""}. Découvrez et commandez ses créations en ligne ou par WhatsApp.`.slice(
        0,
        155
      );
    const image = shop.sample_image || "";
    const absImage = absImageOf(image, originOf(req));

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Person",
      name: shop.name,
      url: canonical,
      description: descText,
      ...(shop.verified ? { image: absImage } : {}),
      ...(shop.location
        ? {
            address: {
              "@type": "PostalAddress",
              addressLocality: shop.location,
              addressCountry: shop.country || undefined,
            },
          }
        : {}),
    };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "website",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html)
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title}</title><meta name="description" content="${descText}"/></head><body><h1>${title}</h1></body></html>`
        );
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

router.get("/sitemap.xml", async (req, res) => {
  try {
    const staticUrls = [
      ["/", "daily", "1.0"],
      ["/vitrine-offre", "hourly", "0.9"],
      ["/createurs", "weekly", "0.7"],
      ["/a-propos", "monthly", "0.7"],
      ["/logiciels", "weekly", "0.8"],
      ["/logiciels/liguad", "monthly", "0.7"],
      ["/logiciels/holy-voice", "monthly", "0.7"],
      ["/contact", "monthly", "0.7"],
      ["/faq", "monthly", "0.6"],
      ["/cgv", "yearly", "0.4"],
      ["/cgu", "yearly", "0.4"],
      ["/mentions-legales", "yearly", "0.4"],
      ["/donnees", "monthly", "0.5"],
      ["/verone", "yearly", "0.4"],
    ];
    const [products, funnelProducts, users, offers, salesFunnels] = await Promise.all([
      // Les produits dont le tunnel de vente est actif sont exposés via leur
      // landing /f/:id (et non /produit/:id) pour éviter deux URL concurrentes.
      q(
        "SELECT id, created_at FROM products WHERE quantity > 0 AND funnel_enabled = FALSE ORDER BY created_at DESC"
      ),
      q("SELECT id, created_at FROM products WHERE funnel_enabled = TRUE ORDER BY created_at DESC"),
      q("SELECT id, role FROM users WHERE role IN ('shop', 'creator') ORDER BY id DESC"),
      q("SELECT id, created_at FROM offers WHERE quantity > 0 ORDER BY id DESC"),
      q("SELECT slug, updated_at FROM sales_funnels WHERE is_published = TRUE ORDER BY updated_at DESC LIMIT 5000"),
    ]);
    const entries = [
      ...staticUrls.map(([loc, freq, prio]) => ({ loc: BASE_URL + loc, freq, prio })),
      ...CITIES.map(([slug]) => ({
        loc: `${BASE_URL}/ville/${slug}`,
        freq: "weekly",
        prio: "0.7",
      })),
      ...offers.map((o) => ({
        loc: `${BASE_URL}/offre/${o.id}`,
        freq: "weekly",
        prio: "0.7",
        lastmod: o.created_at,
      })),
      ...products.map((p) => ({
        loc: `${BASE_URL}/produit/${p.id}`,
        freq: "weekly",
        prio: "0.8",
        lastmod: p.created_at,
      })),
      ...funnelProducts.map((p) => ({
        loc: `${BASE_URL}/f/${p.id}`,
        freq: "daily",
        prio: "0.9",
        lastmod: p.created_at,
      })),
      ...salesFunnels.map((funnel) => ({
        loc: `${BASE_URL}/tunnel/${funnel.slug}`,
        freq: "weekly",
        prio: "0.8",
        lastmod: funnel.updated_at,
      })),
      ...users.map((s) => ({
        loc: s.role === "creator" ? `${BASE_URL}/createur/${s.id}` : `${BASE_URL}/boutique/${s.id}`,
        freq: "weekly",
        prio: "0.7",
      })),
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url><loc>${e.loc}</loc><changefreq>${e.freq}</changefreq><priority>${e.prio}</priority>${e.lastmod ? `<lastmod>${String(e.lastmod).slice(0, 10)}</lastmod>` : ""}</url>`).join("\n")}
</urlset>`;
    res.set("Cache-Control", HTML_CACHE);
    res.vary("Accept");
    res.type("application/xml").send(xml);
  } catch {
    res.status(500).send("Erreur serveur");
  }
});

// robots.txt piloté par l'environnement (PUBLIC_URL), comme le sitemap : la
// bascule de domaine ne demande aucune édition de fichier statique.
router.get("/robots.txt", (req, res) => {
  res.set("Cache-Control", HTML_CACHE);
  res
    .type("text/plain")
    .send(`User-agent: *\nAllow: /\n\nSitemap: ${BASE_URL}/sitemap.xml\n`);
});

const CITIES = [
  ["douala", "Douala"],
  ["yaounde", "Yaoundé"],
  ["bafoussam", "Bafoussam"],
  ["bamenda", "Bamenda"],
  ["garoua", "Garoua"],
  ["maroua", "Maroua"],
  ["kribi", "Kribi"],
  ["limbe", "Limbé"],
  ["buea", "Buéa"],
  ["nkongsamba", "Nkongsamba"],
  ["edea", "Edéa"],
  ["ngaoundere", "Ngaoundéré"],
  ["kumba", "Kumba"],
];

const cityName = (slug) => {
  const found = CITIES.find(([s]) => s === slug);
  if (found) return found[1];
  return slug
    .split("-")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
};

router.get("/ville/:slug", async (req, res) => {
  try {
    const slug = String(req.params.slug || "")
      .trim()
      .toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) return res.status(404).type("html").send(notFoundHtml);
    const name = cityName(slug);
    const [stats] = await q(
      `SELECT COUNT(DISTINCT p.id) AS products,
              COUNT(DISTINCT u.id) AS shops
       FROM products p JOIN users u ON u.id = p.shop_id
       WHERE p.quantity > 0 AND regexp_replace(translate(lower(COALESCE(u.city, '') || ' ' || COALESCE(u.location, '')), 'àâäáéèêëíîïóôöúùûüçñ', 'aaaaeeeeiiiioooouuuucn'), '[^a-z0-9]', '', 'g') ILIKE '%' || $1 || '%'`,
      [slug.replace(/[^a-z0-9]/g, "")]
    );
    const count = Number(stats?.products || 0);
    const title = `Acheter à ${name} — Boutiques et produits | MboppiShop`;
    const canonical = `${originOf(req)}/ville/${slug}`;
    const descText = count
      ? `Commandez ${count} produit${count > 1 ? "s" : ""} des boutiques de ${name} en ligne : téléphones, mode, alimentation, artisanat. Livraison rapide avec MboppiShop.`
      : `Achetez et vendez à ${name} avec MboppiShop : le marché de votre quartier en ligne. Boutiques, créations et livraison.`;

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      url: canonical,
      description: descText,
    };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: OG_DEFAULT,
      ogType: "website",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html)
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title}</title><meta name="description" content="${descText}"/></head><body><h1>${title}</h1></body></html>`
        );
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

router.get("/offre/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(404).type("html").send(notFoundHtml);
    const [o] = await q(
      `SELECT o.*, u.name AS owner_name FROM offers o LEFT JOIN users u ON u.id = o.owner_id WHERE o.id = $1`,
      [id]
    );
    if (!o) return res.status(404).type("html").send(notFoundHtml);
    const photos = parsePhotos(o.photos, null);
    const image = photos[0] || "";
    const absImage = absImageOf(image, originOf(req));
    const title = `${o.name}${o.owner_name ? ` — Offre de ${o.owner_name}` : ""} | MboppiShop`;
    const canonical = `${originOf(req)}/offre/${id}`;
    const promo = Number(o.promo_price);
    const descText = (o.description || `${o.name} en promotion sur MboppiShop.`)
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 155);

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: o.name,
      image: absImage || undefined,
      description: descText,
      url: canonical,
      offers: {
        "@type": "Offer",
        price: String(promo),
        priceCurrency: (o.currency || "XAF").toUpperCase(),
        priceValidUntil: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10),
        availability:
          Number(o.quantity) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        url: canonical,
      },
    };

    let html = await loadIndexHtml();
    html = injectHead(html, {
      title,
      description: descText,
      canonical,
      ogImage: absImage,
      ogType: "product",
    });
    html = injectJsonLd(html, jsonLd);
    if (!html)
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${title}</title><meta name="description" content="${descText}"/></head><body><h1>${title}</h1></body></html>`
        );
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

const STATIC_PAGES = {
  "/a-propos": {
    title: "À propos de MboppiShop — Le marché de votre quartier en ligne",
    description:
      "Découvrez MboppiShop, la plateforme qui connecte boutiques, créateurs, vendeurs, livreurs et clients de votre quartier, en ligne et en toute simplicité.",
  },
  "/contact": {
    title: "Contact — MboppiShop",
    description:
      "Contactez l'équipe MboppiShop : besoin d'aide, question ou suggestion ? Nous sommes à votre écoute.",
  },
  "/faq": {
    title: "Questions fréquentes (FAQ) — MboppiShop",
    description:
      "Les réponses aux questions les plus fréquentes sur MboppiShop : vendre, acheter, commandes, livraison et paiement.",
  },
  "/cgv": {
    title: "Conditions générales de vente — MboppiShop",
    description:
      "Consultez les conditions générales de vente applicables sur la plateforme MboppiShop.",
  },
  "/cgu": {
    title: "Conditions générales d'utilisation — MboppiShop",
    description: "Consultez les conditions générales d'utilisation de la plateforme MboppiShop.",
  },
  "/mentions-legales": {
    title: "Mentions légales — MboppiShop",
    description: "Mentions légales du site MboppiShop : éditeur, hébergement et informations légales.",
  },
  "/donnees": {
    title: "Protection des données — MboppiShop",
    description: "Découvrez comment MboppiShop protège vos données personnelles et votre vie privée.",
  },
  "/formations": {
    title: "Formations en ligne — MboppiShop",
    description: "Découvrez des formations pratiques en ligne sur MboppiShop. Développez vos compétences avec des formateurs passionnés.",
  },
  "/soutien": {
    title: "Soutenir MboppiShop — Faire un don",
    description: "Soutenez MboppiShop par un don pour aider le marché de votre quartier à grandir.",
  },
  "/vitrine-offre": {
    title: "Vitrine des offres et promotions — MboppiShop",
    description: "Toutes les offres et promotions du moment sur MboppiShop, avec remises exclusives.",
  },
  "/createurs": {
    title: "Les créateurs de MboppiShop — Artisanat et créations",
    description:
      "Découvrez les créateurs MboppiShop et leurs créations : artisanat, mode, décoration et plus encore.",
  },
  "/verone": {
    title: "Vérone — MboppiShop",
    description: "La page Vérone de MboppiShop : découvrez tout ce qu'elle propose.",
  },
};

router.get(Object.keys(STATIC_PAGES), async (req, res) => {
  try {
    const page = STATIC_PAGES[req.path];
    if (!page) return res.status(404).type("html").send(notFoundHtml);
    const canonical = originOf(req) + req.path;
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: page.title,
      url: canonical,
      description: page.description,
    };
    let html = await loadIndexHtml();
    html = injectHead(html, {
      title: page.title,
      description: page.description,
      canonical,
      ogImage: OG_DEFAULT,
    });
    html = injectJsonLd(html, jsonLd);
    if (!html) {
      return res
        .status(200)
        .type("html")
        .send(
          `<!doctype html><html lang="fr"><head><meta charset="UTF-8"/><title>${page.title}</title><meta name="description" content="${page.description}"/><link rel="canonical" href="${canonical}"/></head><body><h1>${page.title}</h1><p><a href="${BASE_URL}/">Retour à MboppiShop</a></p></body></html>`
        );
    }
    sendHtml(res, html);
  } catch {
    const html = await loadIndexHtml();
    if (html) return sendHtml(res, html);
    res.status(500).send("Erreur serveur");
  }
});

export default router;
