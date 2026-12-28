const { launchBrowser } = require('./browserManager');
const axios = require("axios");
const cheerio = require("cheerio");
const { descriptionText } = require("./pipeline/validationService");

const MIN_DESCRIPTION_CHARS = Number(process.env.MIN_JOB_DESCRIPTION_CHARS || 240);
const MIN_DESCRIPTION_WORDS = Number(process.env.MIN_JOB_DESCRIPTION_WORDS || 45);
const MAX_DESCRIPTION_CHARS = Number(process.env.MAX_JOB_DESCRIPTION_CHARS || 12000);

const cleanText = (value = "") => String(value)
  .replace(/<[^>]*>/g, " ")
  .replace(/&nbsp;|&amp;|&quot;|&#39;/gi, " ")
  .replace(/\s+/g, " ")
  .trim();

const isNonJobContent = (value = "") => {
  const text = cleanText(value).toLowerCase();
  return /^(?:recruitment )?privacy notice\b|^cookie (?:notice|policy|settings)\b|^terms (?:of use|and conditions)\b|^consent(?: to| for)?\b/.test(text) ||
    /^(?:please be advised that our hiring process|you are applying for a job at|in connection with your application)/.test(text) ||
    text.includes("collects following personal data") ||
    (text.includes("recruitment privacy notice") && text.length > 1000);
};

const getDescriptionQuality = (job = {}) => {
  const title = cleanText(job.title || job.role).toLowerCase();
  const description = cleanText(job.description);
  const words = description ? description.split(" ").length : 0;
  const normalizedDescription = description.toLowerCase();
  const isTitleOnly = normalizedDescription === title;
  const isListingSummary = /^(?:job opening|apply now|read more|view job|view role)$/i.test(description);
  const hasJobDetails = /\b(?:job description|short description|project title|responsibilit(?:y|ies)|qualification(?:s)?|requirement(?:s)?|what you(?:'|’)ll do|you will|must have|skills|experience|about (?:the )?role)\b/i.test(description);
  // Some ATSs publish valid non-English descriptions. They may not contain
  // English section headings or whitespace-separated words, so a substantial
  // job-specific detail page is accepted after privacy-page filtering.
  const hasEnoughContent = words >= MIN_DESCRIPTION_WORDS || description.length >= MIN_DESCRIPTION_CHARS * 3;
  const hasDetailedContent = hasJobDetails || description.length >= 1200;

  return {
    description,
    chars: description.length,
    words,
    isUsable: Boolean(description) && !isTitleOnly && !isListingSummary && !isNonJobContent(description) && hasDetailedContent &&
      description.length >= MIN_DESCRIPTION_CHARS && hasEnoughContent,
  };
};

const collectJsonLdDescriptions = ($) => {
  const descriptions = [];
  $("script[type='application/ld+json']").each((_, element) => {
    try {
      const parsed = JSON.parse($(element).contents().text());
      const graphEntries = Array.isArray(parsed?.["@graph"]) ? parsed["@graph"] : [];
      const entries = Array.isArray(parsed) ? parsed : [parsed, ...graphEntries];
      entries.forEach((entry) => {
        if (entry?.["@type"] === "JobPosting" && entry.description) {
          descriptions.push(cleanText(entry.description));
        }
      });
    } catch (_) {}
  });
  return descriptions;
};

const collectApiDescriptions = (payload, results = [], depth = 0, key = "") => {
  if (depth > 8 || payload == null) return results;

  if (typeof payload === "string") {
    if (/(?:description|detail|responsibilit|qualification|requirement)/i.test(key) &&
      !/(?:legal|privacy|consent|optin|cookie|terms)/i.test(key)) {
      const text = cleanText(payload);
      // A real ATS detail field can be brief; it becomes useful when combined
      // with its responsibilities or qualifications fields from the same payload.
      if (text.length >= 80) results.push(text);
    }
    return results;
  }

  if (Array.isArray(payload)) {
    payload.forEach((item) => collectApiDescriptions(item, results, depth + 1, key));
    return results;
  }

  if (typeof payload === "object") {
    Object.entries(payload).forEach(([childKey, value]) =>
      collectApiDescriptions(value, results, depth + 1, childKey),
    );
  }
  return results;
};

const extractJobSection = (value = "") => {
  const text = cleanText(value);
  const start = text.search(/\b(?:job description|about the role|role overview|responsibilities)\b/i);
  if (start < 0) return "";

  const section = text.slice(start);
  const endMatch = section.match(/\b(?:apply now|apply for this job|privacy statement|terms (?:and conditions|of use)|equal opportunity)\b/i);
  return cleanText(endMatch ? section.slice(0, endMatch.index) : section);
};

const extractDescriptionFromHtml = (html = "") => {
  const $ = cheerio.load(html);
  $("script, style, noscript, nav, header, footer, form, aside").remove();

  const candidates = [
    ...collectJsonLdDescriptions($),
    ...[
      "[data-automation-id*='jobPostingDescription']",
      "[data-testid*='job-description']",
      "#job-description",
      ".job-description",
      ".jobDescription",
      "[class*='job-description']",
      "[class*='jobDescription']",
      "article",
      "main",
    ].map((selector) => cleanText($(selector).first().text())),
  ].filter(Boolean);

  return candidates
    .sort((left, right) => right.length - left.length)
    .find((candidate) => candidate.length >= MIN_DESCRIPTION_CHARS) || "";
};

const extractBestDescription = (candidates = []) => {
  const usable = candidates
    .map(cleanText)
    .filter(Boolean)
    .filter((candidate) => !isNonJobContent(candidate))
    .filter((candidate) => getDescriptionQuality({ description: candidate }).isUsable);

  return usable.sort((left, right) => right.length - left.length)[0] || "";
};

const fetchRenderedJobDescription = async (applyLink) => {
  let browser;
  let context;
  let page;
  const apiDescriptions = [];
  const pendingResponseParses = [];

  try {
    browser = await launchBrowser();
    context = await browser.newContext({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36",
      viewport: { width: 1440, height: 1200 },
      locale: "en-IN",
      extraHTTPHeaders: { "Accept-Language": "en-IN,en;q=0.9" },
    });
    page = await context.newPage();
    page.on("response", (response) => {
      const contentType = response.headers()["content-type"] || "";
      if (!contentType.includes("json") || !/(?:job|requisition|posting|career)/i.test(response.url())) return;
      pendingResponseParses.push((async () => {
        const payload = await response.json().catch(() => null);
        if (payload) collectApiDescriptions(payload, apiDescriptions);
      })());
    });

    await page.goto(applyLink, {
      waitUntil: "domcontentloaded",
      timeout: Number(process.env.JOB_DESCRIPTION_RENDER_TIMEOUT_MS || 25000),
    });

    // Many ATS sites do not request the job detail payload until consent is given.
    const consent = page.getByText(/^(?:accept|accept all|allow all|agree)$/i).first();
    await consent.click({ timeout: 2500 }).catch(() => {});
    await page.waitForFunction(
      () => /job description|responsibilities|qualifications|about the role/i.test(document.body?.innerText || ""),
      { timeout: Number(process.env.JOB_DESCRIPTION_RENDER_SETTLE_MS || 5000) },
    ).catch(() => {});
    // Oracle and Workday often paint the shell before issuing the detail API request.
    await page.waitForTimeout(Number(process.env.JOB_DESCRIPTION_AFTER_RENDER_WAIT_MS || 3000));
    await Promise.allSettled(pendingResponseParses);

    const renderedHtml = await page.content();
    const bodyText = await page.locator("body").innerText().catch(() => "");
    const renderedDescription = extractDescriptionFromHtml(renderedHtml);
    const combinedApiDescription = apiDescriptions.join("\n\n");
    const renderedJobSection = extractJobSection(bodyText);
    return extractBestDescription([
      ...apiDescriptions,
      combinedApiDescription,
      renderedJobSection,
      renderedDescription,
    ]);
  } catch (_) {
    return "";
  } finally {
    await page?.close().catch(() => {});
    await context?.close().catch(() => {});
    await browser?.close().catch(() => {});
  }
};

const fetchJobDescription = async (applyLink) => {
  if (!applyLink || !/^https:\/\//i.test(applyLink)) return "";

  try {
    const url = new URL(applyLink);
    const workday = url.hostname.endsWith('.myworkdayjobs.com') &&
      url.pathname.match(/^\/en-US\/([^/]+)\/job\/(.+)$/);
    if (workday) {
      const tenant = url.hostname.split('.')[0];
      const posting = workday[2].replace(/\/apply\/?$/i, '');
      url.pathname = '/wday/cxs/' + tenant + '/' + workday[1] + '/job/' + posting;
    }
    const response = await axios.get(url.href, {
      timeout: Number(process.env.JOB_DESCRIPTION_FETCH_TIMEOUT_MS || 12000),
      maxContentLength: 2 * 1024 * 1024,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36",
        "Accept-Language": "en-IN,en;q=0.9",
      },
    });
    const staticDescription = workday
      ? descriptionText(response.data?.jobPostingInfo?.jobDescription)
      : extractDescriptionFromHtml(response.data);
    if (getDescriptionQuality({ description: staticDescription }).isUsable) {
      return staticDescription.slice(0, MAX_DESCRIPTION_CHARS);
    }
  } catch (_) {
    // Rendered extraction below is intentionally attempted even after a blocked static request.
  }

  return (await fetchRenderedJobDescription(applyLink)).slice(0, MAX_DESCRIPTION_CHARS);
};

const ensureJobDescription = async (job) => {
  const before = getDescriptionQuality(job);
  if (before.isUsable) return { ready: true, enriched: false, quality: before };

  const extractedDescription = await fetchJobDescription(job.applyLink || job.url);
  if (extractedDescription) job.description = extractedDescription;

  const after = getDescriptionQuality(job);
  if (after.isUsable) return { ready: true, enriched: Boolean(extractedDescription), quality: after };

  return {
    ready: false,
    enriched: Boolean(extractedDescription),
    quality: after,
    reason: "job description unavailable or too short for reliable AI scoring",
  };
};

module.exports = {
  ensureJobDescription,
  getDescriptionQuality,
  extractDescriptionFromHtml,
  collectApiDescriptions,
  fetchRenderedJobDescription,
  fetchJobDescription,
};
