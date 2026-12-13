// Real sources only. Each returns normalized raw jobs; unreachable sources are skipped.
//
// Two kinds of coverage:
//   1. Remote job boards (Himalayas, Remotive, RemoteOK, We Work Remotely, Jobicy)
//   2. Company career boards (Ashby / Lever / Greenhouse) and YC startup jobs.
// Foreign startups that hire from India show up mainly through (2), plus board
// postings whose location or text says worldwide / anywhere / APAC / India.
//
// India eligibility is the hard filter: a role is kept only when the posting itself
// says it is open to someone in India (India / APAC / worldwide / anywhere / global),
// or when a remote role with no stated location says so in its text. US-only,
// EU-only, EMEA-only and Americas-only postings are dropped, not relabelled.
export const COMPANIES = {
  ashby: [
    ["supabase", "Supabase"], ["PostHog", "PostHog"], ["sarvam", "Sarvam AI"],
    ["freehand", "Freehand"], ["signoz", "SigNoz"], ["korza", "Korza"],
    ["firstwork", "FirstWork"], ["sophos", "Sophos"], ["kantiv", "Kantiv"],
  ],
  lever: [
    ["meesho", "Meesho"], ["fampay", "FamPay"], ["paytm", "Paytm"],
    ["gohighlevel", "HighLevel"], ["nium", "Nium"], ["tala", "Tala"],
    ["drivetrain", "Drivetrain"],
  ],
  greenhouse: [
    ["razorpaysoftwareprivatelimited", "Razorpay"], ["karat", "Karat"],
    ["fourkites", "FourKites"], ["gomotive", "Motive"], ["alphasenseindia", "AlphaSense"],
    ["eltropyinc", "Eltropy"], ["justanswer", "JustAnswer"], ["oportun", "Oportun"],
  ],
};

const FX = { USD: 88, EUR: 95, GBP: 112, INR: 1, SGD: 65, AUD: 58, CAD: 64 };
const PM_YES = /product (manager|owner|lead)|\bapm\b|associate product/i;
const PM_NO = /product (marketing|design|operations|analyst)|project|program|engineering manager/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
const EMAIL_BAD = /(example\.|noreply|no-reply|donotreply|sentry|wixpress|\.(png|jpe?g|gif|svg|webp)$)/i;
const HR_LIKE = /^(hr|careers?|jobs?|recruit\w*|talent|people|hiring|apply|resume|cv)/i;
const DOMAINS = {
  "AI / GenAI": /\b(ai|genai|llm|machine learning|ml)\b/i, Security: /security|fraud|risk|identity/i,
  Logistics: /logistic|supply chain|fleet|shipping/i, "Cloud & infra": /cloud|infrastructure|kubernetes|devops|postgres|observability/i,
  "B2B SaaS": /\bb2b\b|saas|enterprise/i, Edtech: /edtech|learning|education|student/i,
  "Developer tools": /developer|\bapi\b|sdk|platform/i, "E-commerce": /e-?commerce|marketplace|merchant|retail/i,
  Payments: /payment|upi|checkout|acquir/i, Fintech: /fintech|banking|neobank|wallet/i,
  "Consumer / B2C": /\bb2c\b|consumer/i, "Lending & credit": /lending|credit|loan/i,
  Gaming: /gaming|igaming|game/i, Healthtech: /health|pharma|clinical/i,
};
const KW = ["sql","analytics","roadmap","b2b","saas","fintech","payments","ai","genai","llm","growth","experimentation","a/b","okr","stakeholder","agile","scrum","api","platform","marketplace","mobile","ux","strategy","data","ml","lending","ecommerce","enterprise"];

async function get(url, json = true) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(url, { signal: c.signal, next: { revalidate: 300 }, headers: { "user-agent": "PMRadar/2.0", accept: json ? "application/json" : "*/*" } });
    if (!r.ok) throw new Error(url + " " + r.status);
    return json ? await r.json() : await r.text();
  } finally { clearTimeout(t); }
}
const text = (h) => String(h || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// HR emails: only addresses literally present in the posting (text or mailto links).
export function findEmails(raw) {
  const all = [...new Set((String(raw || "").match(EMAIL) || []).map((e) => e.toLowerCase().replace(/\.$/, "")))].filter((e) => !EMAIL_BAD.test(e));
  all.sort((a, b) => Number(HR_LIKE.test(b)) - Number(HR_LIKE.test(a)));
  return all.slice(0, 2);
}

// ---------- India eligibility ----------
// Places that, on their own, mean someone in India can take the role.
const INDIA = /\b(india|indian|bengaluru|bangalore|blr|hyderabad|pune|mumbai|delhi|ncr|noida|gurugram|gurgaon|chennai|kolkata|ahmedabad|jaipur|indore|kochi|cochin|trivandrum)\b/i;
// "Worldwide / anywhere / global" locations are open to India unless the text says otherwise.
const WORLDWIDE = /\b(worldwide|anywhere|global|globally|world|location[- ]agnostic|remote[- ]first|fully[- ]distributed|distributed team|international)\b/i;
// APAC and Asia include India.
const APAC = /\b(apac|asia|asia[- ]pacific|south asia|southeast asia)\b/i;
// Specific non-India countries/regions. A remote role limited to these is not India-eligible.
const FOREIGN = /(united states|\busa\b|\bu\.s\.|\bus[- ](?:only|based|remote)|\bus\b(?=[\s,;/)]|$)|\bcanada\b|united kingdom|\buk\b|england|scotland|wales|ireland|europe|european|\beu\b|\bemea\b|germany|france|spain|netherlands|italy|sweden|norway|denmark|finland|switzerland|austria|belgium|poland|portugal|greece|czech|romania|hungary|estonia|latvia|lithuania|ukraine|russia|australia|new zealand|\banz\b|latin america|\blatam\b|brazil|mexico|argentina|colombia|chile|peru|uruguay|americas|north america|philippines|thailand|vietnam|indonesia|malaysia|singapore|japan|korea|china|hong kong|taiwan|\buae\b|dubai|abu dhabi|saudi|qatar|bahrain|kuwait|oman|israel|turkey|south africa|nigeria|kenya|egypt|ghana|morocco|pakistan|bangladesh|sri lanka|nepal|mena)/i;
const REMOTEISH = /remote|anywhere|home[- ]based|distributed|work from home|\bwfh\b|telecommut/i;

// Posting text: does it say India is in scope, or say it is not?
const TEXT_INDIA_YES = /(work from anywhere|remote anywhere|anywhere in the world|hire[s]? (globally|worldwide|anywhere)|hiring (globally|worldwide|anywhere|in india|across india)|open to (candidates )?(worldwide|anywhere|india)|global remote|remote \(global\)|remote,? global|any location|no location restriction|based anywhere|live anywhere|reside anywhere|remote[- ]first|fully distributed|candidates? (based |located )?in india|based in india|residing in india|india[- ]remote|remote[- ]india|remote india|india or (the )?us|apac)/i;
const TEXT_INDIA_NO = /(must be (legally )?(authorized|eligible|able) to work in the (us|u\.s\.|united states|uk|canada|eu)|us work authorization|authorization to work in the (us|united states)|must (reside|be based|live) in the (us|u\.s\.|united states|uk|canada|eu|europe)|only (considering|candidates) (based|located|residing) in|(we|we're|we are) (can |are )?(only )?(able to )?(hire|employ) (in|within) (the )?(us|united states|uk|canada|eu|europe)|not (able|currently able) to (hire|employ) in india|we do not (hire|employ) in india|excluding india|india (is )?not (eligible|supported)|us[- ]only|eu[- ]only|usa only|us based only|candidates must be (in|based in) the us)/i;

const INDIA_CITY = /\b(bengaluru|bangalore|blr|hyderabad|pune|mumbai|delhi|ncr|noida|gurugram|gurgaon|chennai|kolkata|ahmedabad|jaipur|indore|kochi|cochin|trivandrum)\b/i;

function classify(loc, remote, blob) {
  const L = String(loc || "").toLowerCase();
  const india = INDIA.test(L);
  const worldwide = WORLDWIDE.test(L);
  const apac = APAC.test(L);
  const foreign = FOREIGN.test(L);
  const remoteish = !!remote || REMOTEISH.test(L);
  const locRemote = REMOTEISH.test(L);
  const blr = /bengaluru|bangalore|\bblr\b/.test(L);
  // A named Indian city other than Bengaluru, with nothing saying remote, is an office
  // job elsewhere in India - she does not want those.
  const otherCity = INDIA_CITY.test(L.replace(/bengaluru|bangalore|\bblr\b/g, ""));
  if (blr && !remoteish) return /hybrid/.test(blob.toLowerCase()) ? { b: "Hybrid · Bengaluru", p: 2 } : { b: "On-site · Bengaluru", p: 4 };
  if (india && otherCity && !locRemote) return null;
  // India named, or a Bengaluru posting that is also remote (e.g. "Remote (India - Bangalore ONLY)").
  if (india) return { b: "Remote · India", p: 1, open: true };
  // Worldwide / APAC locations are open to India.
  if (worldwide || apac) return { b: "Remote · Anywhere", p: 3, open: true };
  // Limited to specific non-India places: not for her, whatever the remote tag says.
  if (foreign) return null;
  // No usable location string: the posting text has to carry the India signal.
  if (remoteish) {
    const d = String(blob || "");
    if (TEXT_INDIA_NO.test(d)) return null;
    if (TEXT_INDIA_YES.test(d)) return { b: "Remote · Anywhere", p: 3, open: true };
    return null;
  }
  return null;
}

// Salary strings like "$165K - $180K", "₹1.5M - ₹3.5M INR", "$16 - $23 / hourly".
function parseSalary(str) {
  const s = String(str || "");
  if (!s || /hour|hr|month|mo\b/i.test(s)) return {};
  const cur = /₹|INR/i.test(s) ? "INR" : /€|EUR/.test(s) ? "EUR" : /£|GBP/.test(s) ? "GBP" : "USD";
  const nums = [...s.matchAll(/([\d.]+)\s*([KMkm])?/g)].map((m) => Number(m[1]) * (m[2] ? (/k/i.test(m[2]) ? 1e3 : 1e6) : 1));
  if (!nums.length) return {};
  return { min: Math.min(...nums), max: Math.max(...nums), cur };
}

function mk(x) {
  if (!PM_YES.test(x.title) || PM_NO.test(x.title)) return null;
  const html = x.html || x.desc || "";
  const desc = text(html);
  const loc = classify(x.loc, x.remote, x.title + " " + desc.slice(0, 1200) + " " + (x.loc || ""));
  if (!loc) return null;
  const level = /associate|\bapm\b/i.test(x.title) ? "APM" : /senior|\bsr\b\.?|lead|principal|group|head|director/i.test(x.title) ? "Senior PM" : "PM";
  const fx = FX[(x.cur || "USD").toUpperCase()] || 0;
  let lo = null, hi = null;
  if (x.min && fx && x.min > 5000) { lo = Math.round((x.min * fx) / 1e5); hi = Math.round(((x.max || x.min) * fx) / 1e5); }
  const listed = lo != null;
  if (!listed) {
    const base = { APM: [12, 25], PM: [28, 48], "Senior PM": [45, 70] }[level];
    const m = loc.p === 3 ? 1.25 : 1; lo = Math.round(base[0] * m); hi = Math.round(base[1] * m);
  }
  const em = desc.match(/(\d{1,2})\s*(?:\+|-|–|to)?\s*(\d{1,2})?\s*\+?\s*(?:years|yrs)/i);
  const exp = x.exp || (em ? [Number(em[1]), em[2] ? Number(em[2]) : null] : null);
  const blob = x.title + " " + desc;
  const posted = x.posted ? new Date(x.posted).toISOString() : null;
  return {
    id: (x.company + "|" + x.title + "|" + (x.loc || "")).toLowerCase(),
    title: x.title.trim(), company: x.company, url: x.url, via: x.via, kind: x.kind, posted,
    where: loc.b, prio: loc.p, open: !!loc.open, region: x.loc || "", level, lo, hi, listed, exp,
    domains: Object.keys(DOMAINS).filter((d) => DOMAINS[d].test(blob)),
    kw: KW.filter((k) => new RegExp("\\b" + k.replace("/", "\\/") + "\\b", "i").test(blob)),
    emails: findEmails(html + " " + desc),
  };
}

const fns = [];
const src = (name, kind, fn) => fns.push({ name, kind, fn });

src("Himalayas", "board", async () => {
  const out = [];
  for (let p = 1; p <= 6; p++) {
    const d = await get(`https://himalayas.app/jobs/api/search?q=product%20manager&page=${p}`);
    for (const j of d.jobs || []) out.push({
      title: j.title, company: j.companyName, url: j.applicationLink || j.guid, posted: j.pubDate ? j.pubDate * 1000 : null,
      loc: (j.locationRestrictions || []).join(", "), remote: true, html: j.description, min: j.minSalary, max: j.maxSalary, cur: j.currency, via: "Himalayas", kind: "board" });
  }
  return out;
});
src("Remotive", "board", async () => (await get("https://remotive.com/api/remote-jobs?category=product&limit=200")).jobs.map((j) => ({
  title: j.title, company: j.company_name, url: j.url, posted: j.publication_date, loc: j.candidate_required_location, remote: true, html: j.description, via: "Remotive", kind: "board" })));
src("RemoteOK", "board", async () => (await get("https://remoteok.com/api")).filter((j) => j.position).map((j) => ({
  title: j.position, company: j.company, url: j.url, posted: j.date, loc: j.location || "", remote: true, html: j.description, min: j.salary_min, max: j.salary_max, cur: "USD", via: "RemoteOK", kind: "board" })));
src("We Work Remotely", "board", async () => {
  const xml = await get("https://weworkremotely.com/categories/remote-product-jobs.rss", false);
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const g = (t) => (m[1].match(new RegExp("<" + t + ">(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</" + t + ">")) || [])[1] || "";
    const [company, ...rest] = g("title").split(": ");
    return { title: rest.join(": ") || company, company: rest.length ? company : "Unknown", url: g("link"), posted: g("pubDate"), loc: g("region") || "", remote: true, html: g("description"), via: "We Work Remotely", kind: "board" };
  });
});
// Jobicy states the hiring geography per posting (Anywhere / APAC / India / country list),
// which makes it the cleanest board for "will they take someone in India".
src("Jobicy", "board", async () => {
  const out = [];
  for (const geo of ["anywhere", "apac", "india"]) {
    const d = await get(`https://jobicy.com/api/v2/remote-jobs?count=100&geo=${geo}`);
    for (const j of d.jobs || []) out.push({
      title: j.jobTitle, company: j.companyName, url: j.url, posted: j.pubDate, loc: j.jobGeo || "",
      remote: true, html: j.jobDescription, min: j.annualSalaryMin, max: j.annualSalaryMax, cur: j.salaryCurrency, via: "Jobicy", kind: "board" });
  }
  return out;
});
// Y Combinator startup jobs: the public listings page embeds the postings as JSON,
// including the location string and the stated experience bar.
src("YC startups", "company", async () => {
  const pages = ["https://www.ycombinator.com/jobs/role/product-manager", "https://www.ycombinator.com/jobs/role/product-manager/remote", "https://www.ycombinator.com/jobs/role/product-manager/india"];
  const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const age = (s) => {
    const m = String(s || "").match(/(\d+)\s*(hour|day|week|month|year)/i);
    if (!m) return null;
    const ms = { hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6, year: 31536e6 }[m[2].toLowerCase()];
    return Date.now() - Number(m[1]) * ms;
  };
  const out = [];
  for (const u of pages) {
    let html = "";
    try { html = await get(u, false); } catch { continue; }
    const m = html.match(/data-page="([\s\S]*?)"/);
    if (!m) continue;
    let data; try { data = JSON.parse(unesc(m[1])); } catch { continue; }
    for (const j of (data.props && data.props.jobPostings) || []) {
      const sal = parseSalary(j.salaryRange);
      const yrs = String(j.minExperience || "").match(/(\d+)/);
      out.push({
        title: j.title, company: j.companyName, url: "https://www.ycombinator.com" + (j.url || ""),
        posted: age(j.createdAt), loc: j.location || "", remote: /remote/i.test(j.location || ""),
        html: (j.companyOneLiner || "") + " " + (j.salaryRange || ""), min: sal.min, max: sal.max, cur: sal.cur,
        exp: yrs ? [Number(yrs[1]), null] : null, via: "YC startups", kind: "company" });
    }
  }
  return out;
});
for (const [o, name] of COMPANIES.ashby) src("Ashby " + o, "company", async () => (await get(`https://api.ashbyhq.com/posting-api/job-board/${o}?includeCompensation=true`)).jobs.map((j) => ({
  title: j.title, company: name, url: j.jobUrl, posted: j.publishedAt,
  loc: [j.location, ...((j.secondaryLocations || []).map((l) => l.location))].filter(Boolean).join(" / "),
  remote: j.isRemote, html: j.descriptionHtml || j.descriptionPlain, via: name + " careers", kind: "company" })));
for (const [o, name] of COMPANIES.lever) src("Lever " + o, "company", async () => (await get(`https://api.lever.co/v0/postings/${o}?mode=json`)).map((j) => ({
  title: j.text, company: name, url: j.hostedUrl, posted: j.createdAt,
  loc: j.categories?.location, remote: j.workplaceType === "remote",
  min: j.salaryRange && j.salaryRange.interval === "per-year-salary" ? j.salaryRange.min : null,
  max: j.salaryRange && j.salaryRange.interval === "per-year-salary" ? j.salaryRange.max : null,
  cur: j.salaryRange?.currency,
  html: (j.description || "") + (j.lists || []).map((l) => l.content).join(" ") + (j.additional || ""), via: name + " careers", kind: "company" })));
for (const [o, name] of COMPANIES.greenhouse) src("Greenhouse " + o, "company", async () => (await get(`https://boards-api.greenhouse.io/v1/boards/${o}/jobs?content=true`)).jobs.map((j) => ({
  title: j.title, company: name, url: j.absolute_url, posted: j.updated_at, loc: j.location?.name, remote: false, html: j.content, via: name + " careers", kind: "company" })));

export async function scanAll() {
  const res = await Promise.allSettled(fns.map((s) => s.fn()));
  let ok = 0, read = 0; const seen = new Map(); const failed = [];
  // Same role can arrive from a board and from the company's own careers page.
  // Keep the better record: India-remote over anywhere, listed pay over estimated,
  // and the employer's own board over an aggregator.
  const better = (a, b) => (a.prio - b.prio) || (Number(b.listed) - Number(a.listed)) || (Number(b.kind === "company") - Number(a.kind === "company"));
  const byRole = new Map();
  res.forEach((r, i) => {
    if (r.status !== "fulfilled") { failed.push(fns[i].name); return; }
    ok++; read += r.value.length;
    for (const raw of r.value) {
      let j; try { j = mk({ ...raw, company: raw.company || "Unknown" }); } catch { j = null; }
      if (!j) continue;
      const role = (j.company + "|" + j.title).toLowerCase().replace(/\s+/g, " ");
      const prev = byRole.get(role);
      if (!prev || better(j, prev) < 0) byRole.set(role, j);
      seen.set(j.id, j);
    }
  });
  seen.clear();
  for (const j of byRole.values()) seen.set(j.id, j);
  const target = [30, 50];
  const jobs = [...seen.values()].map((j) => {
    const age = j.posted ? (Date.now() - new Date(j.posted)) / 864e5 : 60;
    const score = { 1: 30, 2: 26, 3: 20, 4: 16 }[j.prio] + (j.hi >= target[0] && j.lo <= target[1] ? 20 : 8) + (age <= 1 ? 20 : age <= 7 ? 14 : age <= 30 ? 8 : 2) + (j.listed ? 5 : 0) + (j.level === "APM" ? 5 : 10) + (!j.exp || (j.exp[0] >= 2 && j.exp[0] <= 7) ? 10 : 0);
    return { ...j, score: Math.min(100, score + 5) };
  }).sort((a, b) => b.score - a.score);
  return { scannedAt: new Date().toISOString(), sources: { ok, total: fns.length, failed }, read, jobs };
}
