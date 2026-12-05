import { escapeHtml as esc, stripMarkdown } from './markdown.js'
import { buildFaq, buildAbout } from '../data/content.js'
import { renderPolicy } from '../routes/policies.js'

export const CAT_LABELS = { cakes: 'Cakes', pastries: 'Pastries', breads: 'Breads', cookies: 'Cookies', snacks: 'Savouries' }
export const DEFAULT_OG_IMAGE = 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1200&q=80'
export const THEME_COLOR = '#fff4f2'
/** Branded 1200×630 share card shipped with the website (website/public/og-image.jpg). */
export const ogImage = (base) => `${base}/og-image.jpg`

export function to12h(t) {
  const [h, m] = String(t || '00:00').split(':').map(Number)
  const ap = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${ap}`
}

/** Settings plus pretty opening-hour labels. */
export function withLabels(s) {
  return {
    ...s,
    weekdayOpenLabel: to12h(s.weekdayOpen), weekdayCloseLabel: to12h(s.weekdayClose),
    sundayOpenLabel: to12h(s.sundayOpen), sundayCloseLabel: to12h(s.sundayClose),
  }
}

// Public website origins that may ask this API to render SEO for them (the website can live on
// Cloudflare Pages while this server only runs the API).
const PUBLIC_ORIGIN = /^https:\/\/([a-z0-9-]+\.)?radhekrishnabakery\.pages\.dev$/
const extraOrigins = () => (process.env.CORS_ORIGINS || '').split(',').map((x) => x.trim().replace(/\/$/, '')).filter(Boolean)

export function siteUrl(req, db) {
  if (db.settings.siteUrl) return db.settings.siteUrl.replace(/\/$/, '')
  const fwd = String(req.get('x-site-url') || '').replace(/\/$/, '')
  if (fwd && (PUBLIC_ORIGIN.test(fwd) || extraOrigins().includes(fwd))) return fwd
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, '')
  return `${req.protocol}://${req.get('host')}`
}

const abs = (base, u) => (!u ? '' : /^https?:\/\//.test(u) ? u : `${base}${u.startsWith('/') ? '' : '/'}${u}`)
const cityPhrase = (s) => (s.city ? ` in ${s.city}` : '')
const clip = (t, n = 158) => (t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…`)

export const STATIC_PAGES = [
  { path: '/', priority: 1.0, changefreq: 'daily' },
  { path: '/menu', priority: 0.9, changefreq: 'daily' },
  { path: '/custom-cakes', priority: 0.8, changefreq: 'weekly' },
  { path: '/about', priority: 0.6, changefreq: 'monthly' },
  { path: '/contact', priority: 0.6, changefreq: 'monthly' },
  { path: '/faq', priority: 0.6, changefreq: 'monthly' },
]

function businessJsonLd(base, s) {
  const days = (list) => list
  return {
    '@type': ['Bakery', 'FoodEstablishment', 'LocalBusiness'],
    '@id': `${base}/#business`,
    name: s.businessName,
    url: `${base}/`,
    image: [ogImage(base), DEFAULT_OG_IMAGE],
    logo: { '@type': 'ImageObject', url: `${base}/icon-512.png`, width: 512, height: 512 },
    telephone: s.phone,
    email: s.email,
    description: `${s.businessName} — freshly baked cakes, custom celebration cakes, pastries, breads and cookies${cityPhrase(s)}. 100% vegetarian, eggless options, Cash on Delivery.`,
    priceRange: '₹₹',
    servesCuisine: ['Bakery', 'Cakes', 'Pastries', 'Indian fusion desserts'],
    suitableForDiet: 'https://schema.org/VegetarianDiet',
    paymentAccepted: 'Cash on Delivery',
    currenciesAccepted: 'INR',
    foundingDate: String(s.foundedYear),
    hasMenu: `${base}/menu`,
    acceptsReservations: false,
    address: {
      '@type': 'PostalAddress',
      streetAddress: s.address,
      ...(s.city ? { addressLocality: s.city } : {}),
      ...(s.state ? { addressRegion: s.state } : {}),
      ...(s.pincode ? { postalCode: s.pincode } : {}),
      addressCountry: 'IN',
    },
    ...(s.lat && s.lng ? { geo: { '@type': 'GeoCoordinates', latitude: Number(s.lat), longitude: Number(s.lng) } } : {}),
    areaServed: s.city ? { '@type': 'City', name: s.city } : { '@type': 'Country', name: 'India' },
    openingHoursSpecification: [
      { '@type': 'OpeningHoursSpecification', dayOfWeek: days(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']), opens: s.weekdayOpen, closes: s.weekdayClose },
      { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Sunday', opens: s.sundayOpen, closes: s.sundayClose },
    ],
    sameAs: [s.instagram, s.facebook, s.googleBusinessUrl, s.justdialUrl, s.zomatoUrl, s.swiggyUrl].filter((u) => /^https?:\/\//.test(u || '')),
    ...(s.googleBusinessUrl ? { hasMap: s.googleBusinessUrl } : s.lat && s.lng ? { hasMap: `https://www.google.com/maps?q=${s.lat},${s.lng}` } : {}),
    keywords: [`cake shop${cityPhrase(s)}`, `bakery${cityPhrase(s)}`, `eggless cakes${cityPhrase(s)}`, `birthday cake delivery${cityPhrase(s)}`, `custom cakes${cityPhrase(s)}`, 'pure veg bakery'].join(', '),
    knowsAbout: ['Eggless cakes', 'Custom birthday cakes', 'Wedding and anniversary cakes', 'Pastries', 'Fresh bread', 'Cookies', 'Indian fusion desserts like rasmalai cake'],
    potentialAction: { '@type': 'OrderAction', target: { '@type': 'EntryPoint', urlTemplate: `${base}/menu`, actionPlatform: ['http://schema.org/DesktopWebPlatform', 'http://schema.org/MobileWebPlatform'] }, deliveryMethod: ['http://purl.org/goodrelations/v1#DeliveryModeOwnFleet', 'http://purl.org/goodrelations/v1#DeliveryModePickUp'], priceSpecification: { '@type': 'PriceSpecification', priceCurrency: 'INR' } },
  }
}

function siteJsonLd(base, s) {
  return {
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    url: `${base}/`,
    name: s.businessName,
    inLanguage: 'en-IN',
    publisher: { '@id': `${base}/#business` },
    potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${base}/menu?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
  }
}

// Gives Google a hint about the main sections (helps site-links like "About / Menu / Hours / Contact")
function navJsonLd(base, s, policies) {
  const items = [
    ['Menu', '/menu'], ['Custom Cakes', '/custom-cakes'], ['About', '/about'], ['Contact & Hours', '/contact'], ['FAQ', '/faq'],
    ...policies.map((p) => [p.title, `/policy/${p.slug}`]),
  ]
  return items.map(([name, path]) => ({ '@type': 'SiteNavigationElement', name, url: `${base}${path}` }))
}

const breadcrumb = (base, crumbs) => ({
  '@type': 'BreadcrumbList',
  itemListElement: crumbs.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${base}${path}` })),
})

function productJsonLd(base, s, p) {
  return {
    '@type': 'Product',
    '@id': `${base}/product/${p.slug}#product`,
    name: p.name,
    description: p.desc,
    image: [abs(base, p.img)],
    sku: `RKB-${p.id}`,
    category: CAT_LABELS[p.cat] || p.cat,
    brand: { '@type': 'Brand', name: s.businessName },
    ...(p.ingredients ? { material: p.ingredients } : {}),
    ...(p.eggless ? { suitableForDiet: 'https://schema.org/VegetarianDiet' } : {}),
    offers: {
      '@type': 'Offer',
      url: `${base}/product/${p.slug}`,
      priceCurrency: 'INR',
      price: String(p.price),
      priceValidUntil: `${new Date().getFullYear() + 1}-12-31`,
      itemCondition: 'https://schema.org/NewCondition',
      availability: p.available === false || (p.stock !== null && p.stock !== undefined && p.stock <= 0) ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      seller: { '@id': `${base}/#business` },
      acceptedPaymentMethod: { '@type': 'PaymentMethod', name: 'Cash on Delivery' },
      shippingDetails: {
        '@type': 'OfferShippingDetails',
        shippingRate: { '@type': 'MonetaryAmount', value: String(s.deliveryFee), currency: 'INR' },
        shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'IN', ...(s.pincode ? { postalCode: s.pincode } : {}) },
        deliveryTime: {
          '@type': 'ShippingDeliveryTime',
          handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
          transitTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
        },
      },
      // Fresh food: no returns once delivered (see the cancellation & refund policy)
      hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', applicableCountry: 'IN', returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted', merchantReturnLink: `${base}/policy/cancellation-and-refund` },
    },
  }
}

const nav = (base) => `<nav><a href="${base}/">Home</a> · <a href="${base}/menu">Menu</a> · <a href="${base}/custom-cakes">Custom Cakes</a> · <a href="${base}/about">About</a> · <a href="${base}/contact">Contact</a> · <a href="${base}/faq">FAQ</a></nav>`
const productList = (base, products) => `<ul>${products.map((p) => `<li><a href="${base}/product/${p.slug}">${esc(p.name)}</a> — ₹${p.price} / ${esc(p.unit)}. ${esc(p.desc)}</li>`).join('')}</ul>`

/**
 * Works out everything a crawler needs for a URL path: <title>, description, canonical,
 * Open Graph image, JSON-LD and a plain-HTML body that is placed inside #root
 * (React replaces it once the app boots). Returns { status, ... }.
 */
export function pageMeta(path, query, db, base) {
  const s = withLabels(db.settings)
  const city = cityPhrase(s)
  const live = db.products.filter((p) => p.available !== false)
  const policies = db.policies
  const biz = businessJsonLd(base, s)
  const site = siteJsonLd(base, s)
  const graph = (...extra) => ({ '@context': 'https://schema.org', '@graph': [biz, site, ...extra] })
  const footer = `<footer><p>${esc(s.businessName)}, ${esc(s.address)}. Phone ${esc(s.phone)}. Payment: Cash on Delivery only.</p><p>${policies.map((p) => `<a href="${base}/policy/${p.slug}">${esc(p.title)}</a>`).join(' · ')}</p></footer>`
  const wrap = (h1, inner) => `<header>${nav(base)}</header><main><h1>${esc(h1)}</h1>${inner}</main>${footer}`

  let m
  if (path === '/' || path === '') {
    const h1 = `${s.businessName}: fresh cakes, eggless cakes & custom birthday cakes${city}`
    const where = s.city ? ` in ${s.city}${s.state === 'RJ' ? ', Rajasthan' : ''}` : ''
    m = {
      title: `${s.businessName}${s.city ? `, ${s.city}` : ''} | Fresh, Eggless & Custom Cakes`,
      description: clip(`Order fresh birthday cakes, eggless cakes, custom celebration cakes, pastries, breads and cookies${city} from ${s.businessName}. 100% pure veg, home delivery or pickup, Cash on Delivery.`),
      jsonld: graph(...navJsonLd(base, s, policies)),
      body: wrap(h1, `<p>${esc(s.businessName)} is a 100% vegetarian bakery and cake shop${esc(where)}, baking since ${s.foundedYear}. We bake cakes, pastries, breads, cookies and savouries fresh every morning, make eggless and custom birthday, anniversary and wedding cakes, take bulk and corporate orders, and deliver at home${esc(city)}. All orders are Cash on Delivery.</p>
<h2>Why order from us</h2><ul><li>100% pure veg kitchen, every cake available eggless</li><li>Custom cakes designed online with an instant price</li><li>Home delivery${esc(city)} (₹${s.deliveryFee}, free above ₹${s.freeDeliveryMin}) or free pickup</li><li>Pay cash on delivery, no online payment needed</li></ul>
<h2>Popular right now</h2>${productList(base, live.slice(0, 24))}
<h2>Visit us</h2><p>${esc(s.address)}. Open Monday–Saturday ${s.weekdayOpenLabel}–${s.weekdayCloseLabel}, Sunday ${s.sundayOpenLabel}–${s.sundayCloseLabel}. Phone ${esc(s.phone)}.</p>`),
    }
  } else if (path === '/menu') {
    const cat = CAT_LABELS[query.cat] ? query.cat : ''
    const label = CAT_LABELS[cat]
    const items = cat ? live.filter((p) => p.cat === cat) : live
    const CAT_COPY = {
      cakes: `Birthday, anniversary and celebration cakes${city}, baked fresh and available eggless. Order online with Cash on Delivery.`,
      pastries: `Fresh pastries${city}, from classic chocolate to desi-fusion rasmalai. Pure veg, baked daily.`,
      breads: `Fresh bread${city}, baked every morning: sourdough, milk bread and more from a pure-veg kitchen.`,
      cookies: `Butter cookies, nankhatai and gift boxes${city}. Freshly baked, pure veg, Cash on Delivery.`,
      snacks: `Hot puffs, sandwiches and savoury bakes${city}. Pure veg, fresh every day.`,
    }
    const h1 = label ? `${label}${city}` : `${s.businessName} menu`
    m = {
      title: label ? `${label}${city} | Order Online | ${s.businessName}` : `Menu — Order Cakes, Pastries, Breads & Cookies Online${city} | ${s.businessName}`,
      description: label ? clip(`${CAT_COPY[cat]} ${items.length} items from ${s.businessName}.`) : `Browse the full ${s.businessName} menu: ${live.length}+ fresh cakes, pastries, breads, cookies and savouries${city}. Pure veg, eggless options. Cash on Delivery.`,
      canonicalPath: cat ? `/menu?cat=${cat}` : '/menu',
      pageType: 'CollectionPage',
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['Menu', '/menu'], ...(label ? [[label, `/menu?cat=${cat}`]] : [])]), {
        '@type': 'ItemList', name: label ? `${label} at ${s.businessName}` : `${s.businessName} menu`,
        itemListElement: items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${base}/product/${p.slug}`, name: p.name })),
      }),
      body: wrap(h1, `${label ? `<p>${esc(CAT_COPY[cat])}</p>` : ''}${productList(base, items)}`),
    }
  } else if (path.startsWith('/product/')) {
    const slug = decodeURIComponent(path.slice(9)).replace(/\/$/, '')
    const p = db.products.find((x) => x.slug === slug)
    if (!p || p.available === false) return { status: 404, noindex: true, title: `Product not found | ${s.businessName}`, description: 'This product is no longer available.', jsonld: graph(), body: wrap('Product not found', `<p><a href="${base}/menu">Browse our menu</a></p>`) }
    const catLabel = CAT_LABELS[p.cat] || 'Bakery'
    const extras = [p.eggless ? 'Eggless' : '', `₹${p.price} / ${p.unit}`].filter(Boolean).join(' · ')
    m = {
      title: `${p.name} | ${s.businessName}${s.city ? `, ${s.city}` : ''}`,
      description: clip(`${p.desc} ${extras}. Fresh from ${s.businessName}${city}. Cash on Delivery.`),
      image: abs(base, p.img), imageAlt: `${p.name} from ${s.businessName}`, type: 'product', pageType: 'ItemPage',
      price: p.price, inStock: !(p.stock !== null && p.stock !== undefined && p.stock <= 0),
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['Menu', '/menu'], [catLabel, `/menu?cat=${p.cat}`], [p.name, `/product/${p.slug}`]]), productJsonLd(base, s, p)),
      body: wrap(p.name, `<p>${esc(p.desc)}</p><p>Price: ₹${p.price} per ${esc(p.unit)}. ${p.eggless ? 'Eggless, 100% vegetarian.' : 'Vegetarian.'} Cash on Delivery.</p>${p.ingredients ? `<p>Ingredients: ${esc(p.ingredients)}</p>` : ''}${p.allergens ? `<p>Allergens: ${esc(p.allergens)}</p>` : ''}${p.serves ? `<p>Serves: ${esc(p.serves)}</p>` : ''}<p><a href="${base}/menu">Back to menu</a></p>`),
    }
  } else if (path === '/custom-cakes') {
    m = {
      title: `Custom Cakes${city} — Design Your Birthday, Wedding & Anniversary Cake | ${s.businessName}`,
      description: `Design a custom cake${city}: pick the occasion, flavour, weight and message, see an instant price estimate and order with Cash on Delivery. Eggless on request. By ${s.businessName}.`,
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['Custom cakes', '/custom-cakes']]), { '@type': 'Service', name: 'Custom celebration cakes', serviceType: 'Custom cake design and baking', provider: { '@id': `${base}/#business` }, areaServed: s.city || 'India', offers: { '@type': 'Offer', priceCurrency: 'INR', price: '550', description: 'Starting price for a 500 g custom cake' } }),
      body: wrap('Custom celebration cakes', `<p>Choose the occasion (birthday, anniversary, wedding, kids theme, corporate), flavour (chocolate truffle, butterscotch, pineapple, red velvet, rasmalai, Lotus Biscoff), weight (0.5 kg to 3 kg), and message. Eggless on request. Order at least 24 hours ahead. Cash on Delivery.</p>`),
    }
  } else if (path === '/about') {
    const a = buildAbout(s)
    m = {
      title: `About ${s.businessName} — Our Story${city}`,
      description: clip(a.paragraphs[0]),
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['About', '/about']]), { '@type': 'AboutPage', url: `${base}/about`, name: `About ${s.businessName}` }),
      body: wrap(a.headline, a.paragraphs.map((t) => `<p>${esc(t)}</p>`).join('') + `<ul>${a.pillars.map((p) => `<li><strong>${esc(p.title)}</strong>: ${esc(p.text)}</li>`).join('')}</ul>`),
    }
  } else if (path === '/contact') {
    m = {
      title: `Contact, Address & Opening Hours${city} | ${s.businessName}`,
      description: `Find ${s.businessName} at ${s.address}. Open Mon–Sat ${s.weekdayOpenLabel}–${s.weekdayCloseLabel}, Sunday ${s.sundayOpenLabel}–${s.sundayCloseLabel}. Call ${s.phone} or send a bulk-order enquiry.`,
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['Contact', '/contact']]), { '@type': 'ContactPage', url: `${base}/contact`, name: `Contact ${s.businessName}` }),
      body: wrap(`Contact ${s.businessName}`, `<p>Address: ${esc(s.address)}</p><p>Phone: ${esc(s.phone)}</p><p>Email: ${esc(s.email)}</p><h2>Opening hours</h2><p>Monday–Saturday: ${s.weekdayOpenLabel} – ${s.weekdayCloseLabel}</p><p>Sunday: ${s.sundayOpenLabel} – ${s.sundayCloseLabel}</p>`),
    }
  } else if (path === '/faq') {
    const faq = buildFaq(s)
    m = {
      title: `FAQ: Delivery, COD & Custom Cakes | ${s.businessName}`,
      description: `Answers about ordering, Cash on Delivery, delivery fee, eggless cakes, custom cake notice and cancellations at ${s.businessName}.`,
      jsonld: graph(breadcrumb(base, [['Home', '/'], ['FAQ', '/faq']]), { '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }),
      body: wrap('Frequently asked questions', faq.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join('')),
    }
  } else if (path.startsWith('/policy/')) {
    const slug = path.slice(8).replace(/\/$/, '')
    const pol = policies.find((x) => x.slug === slug)
    if (!pol) return { status: 404, noindex: true, title: `Page not found | ${s.businessName}`, description: '', jsonld: graph(), body: wrap('Page not found', '') }
    const r = renderPolicy(pol, db.settings)
    m = {
      title: `${pol.title} | ${s.businessName}`,
      description: clip(`${pol.summary} ${stripMarkdown(r.body).slice(0, 120)}`),
      jsonld: graph(breadcrumb(base, [['Home', '/'], [pol.title, `/policy/${pol.slug}`]])),
      body: wrap(pol.title, r.html),
    }
  } else if (path === '/track-order') {
    m = { title: `Track your order | ${s.businessName}`, description: 'Track the status of your order.', noindex: true, jsonld: graph(), body: wrap('Track your order', '') }
  } else {
    return { status: 404, noindex: true, title: `Page not found | ${s.businessName}`, description: 'The page you are looking for does not exist.', jsonld: graph(), body: wrap('Page not found', `<p><a href="${base}/menu">Browse our menu</a></p>`) }
  }

  const canonicalPath = m.canonicalPath || (path === '' ? '/' : path.replace(/\/$/, '') || '/')
  const canonical = `${base}${canonicalPath}`
  // A WebPage node ties each URL to the business and site (helps Google and AI answer engines).
  m.jsonld?.['@graph']?.push({
    '@type': m.pageType || 'WebPage', '@id': `${canonical}#webpage`, url: canonical, name: m.title, description: m.description,
    inLanguage: 'en-IN', isPartOf: { '@id': `${base}/#website` }, about: { '@id': `${base}/#business` },
    primaryImageOfPage: { '@type': 'ImageObject', url: m.image || ogImage(base) },
  })
  return { status: 200, type: 'website', ...m, canonical, siteName: s.businessName, locale: 'en_IN' }
}

/** Everything that goes into <head> for a page (meta, Open Graph, JSON-LD). */
export function headTags(meta, base, s) {
  const tag = (name, content) => `<meta name="${name}" content="${esc(content)}" />`
  const og = (prop, content) => `<meta property="${prop}" content="${esc(content)}" />`
  const jsonld = `<script type="application/ld+json">${JSON.stringify(meta.jsonld).replace(/</g, '\\u003c')}</script>`
  const image = meta.image || ogImage(base)
  const isDefault = !meta.image
  const imageAlt = meta.imageAlt || `${s.businessName}${s.city ? `, ${s.city}` : ''}: fresh cakes, pastries and custom celebration cakes`
  return [
    `<link rel="canonical" href="${esc(meta.canonical || base + '/')}" />`,
    tag('description', meta.description || ''),
    tag('robots', meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'),
    tag('theme-color', THEME_COLOR),
    tag('application-name', s.businessName),
    tag('apple-mobile-web-app-title', s.businessName),
    tag('format-detection', 'telephone=yes'),
    s.googleVerification ? tag('google-site-verification', s.googleVerification) : '',
    s.bingVerification ? tag('msvalidate.01', s.bingVerification) : '',
    // Geo tags: local relevance signals
    s.city ? tag('geo.placename', s.city) : '',
    s.state ? tag('geo.region', `IN-${s.state}`) : '',
    s.lat && s.lng ? tag('geo.position', `${s.lat};${s.lng}`) : '',
    s.lat && s.lng ? tag('ICBM', `${s.lat}, ${s.lng}`) : '',
    og('og:site_name', s.businessName), og('og:type', meta.type || 'website'), og('og:locale', 'en_IN'),
    og('og:title', meta.title), og('og:description', meta.description || ''), og('og:url', meta.canonical || base),
    og('og:image', image), og('og:image:secure_url', image), og('og:image:alt', imageAlt),
    isDefault ? og('og:image:width', '1200') : '', isDefault ? og('og:image:height', '630') : '', isDefault ? og('og:image:type', 'image/jpeg') : '',
    meta.price ? og('product:price:amount', String(meta.price)) : '', meta.price ? og('product:price:currency', 'INR') : '',
    meta.price ? og('product:availability', meta.inStock === false ? 'out of stock' : 'in stock') : '',
    tag('twitter:card', 'summary_large_image'), tag('twitter:title', meta.title), tag('twitter:description', meta.description || ''),
    tag('twitter:image', image), tag('twitter:image:alt', imageAlt),
    `<link rel="sitemap" type="application/xml" href="${base}/sitemap.xml" />`,
    `<link rel="alternate" type="text/plain" href="${base}/llms.txt" title="LLM-readable site summary" />`,
    jsonld,
  ].filter(Boolean).join('\n    ')
}

/** Fills the built index.html with meta tags, JSON-LD and the crawler-visible body. */
export function injectHtml(template, meta, base, s) {
  const head = headTags(meta, base, s)
  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${esc(meta.title)}</title>`)
    .replace(/<meta\s+name="description"[^>]*>\s*/i, '')
    .replace(/<meta\s+name="theme-color"[^>]*>\s*/i, '')
    .replace('</head>', `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${meta.body || ''}</div>`)
  html = html.replace(/<html lang="en(-IN)?">/, '<html lang="en-IN">')
  return html
}

export function llmsTxt(db, base, full = false) {
  const s = withLabels(db.settings)
  const live = db.products.filter((p) => p.available !== false)
  const lines = [
    `# ${s.businessName}`,
    '',
    `> ${s.businessName} is a 100% vegetarian bakery${cityPhrase(s)} (est. ${s.foundedYear}) selling fresh cakes, custom celebration cakes, pastries, breads, cookies and savouries, with eggless options. Orders are placed on the website and paid by Cash on Delivery (COD) only — no online payment. Home delivery and shop pickup are available.`,
    '',
    '## Key facts',
    `- Address: ${s.address}${s.city ? ` (${s.city}${s.state ? `, ${s.state}` : ''}${s.pincode ? ` ${s.pincode}` : ''})` : ''}`,
    `- Phone / WhatsApp: ${s.phone}`,
    `- Email: ${s.email}`,
    `- Hours: Mon–Sat ${s.weekdayOpenLabel}–${s.weekdayCloseLabel}; Sunday ${s.sundayOpenLabel}–${s.sundayCloseLabel}`,
    `- Payment: Cash on Delivery only`,
    `- Delivery fee: ₹${s.deliveryFee}, free above ₹${s.freeDeliveryMin}; pickup is free`,
    `- Custom cakes: order 24h ahead (48h for large/themed cakes)`,
    s.fssai ? `- FSSAI licence: ${s.fssai}` : '',
    '',
    '## Pages',
    `- [Home](${base}/)`, `- [Full menu](${base}/menu)`, `- [Custom cake designer](${base}/custom-cakes)`, `- [About us](${base}/about)`, `- [Contact & hours](${base}/contact)`, `- [FAQ](${base}/faq)`,
    '',
    '## Policies',
    ...db.policies.map((p) => `- [${p.title}](${base}/policy/${p.slug}): ${p.summary}`),
    '',
    '## Menu',
    ...live.map((p) => `- [${p.name}](${base}/product/${p.slug}): ₹${p.price} / ${p.unit}${p.eggless ? ', eggless' : ''}. ${p.desc}`),
  ]
  if (full) {
    lines.push('', '## FAQ', ...buildFaq(s).flatMap((f) => [`### ${f.q}`, f.a, '']))
    lines.push('## About', ...buildAbout(s).paragraphs)
  }
  return lines.filter((l) => l !== undefined).join('\n') + '\n'
}
