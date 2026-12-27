// Define each filter once and copy it for each company.
const engineering = {
  allowedLocations: ["india", "remote", "bengaluru", "bangalore", "hyderabad", "pune", "gurgaon", "noida"],
  targetKeywords: ["software engineer", "software development engineer", "sde", "backend", "developer", "api", "java", "python", "node", "golang"],
  excludedKeywords: ["senior", "sr ", "sr.", "staff", "principal", "manager", "director", "lead", "architect", "1-3", "1 to 3", "2+", "3+"],
};
const software = {
  allowedLocations: ["india", "remote", "bengaluru", "bangalore", "gurgaon", "gurugram", "hyderabad", "pune", "noida"],
  targetKeywords: ["software engineer", "software development engineer", "sde", "backend", "frontend", "full stack", "developer", "javascript", "typescript", "node", "python", "java", "react", "ai", "machine learning", "software engineering", "full-stack", "front end", "back end", "programmer", "graduate engineer"],
  excludedKeywords: ["senior", "sr ", "sr.", "staff", "principal", "manager", "director", "lead", "architect", "3+", "4+", "5+"],
};
const chips = {
  allowedLocations: ["india", "remote", "bengaluru", "bangalore", "hyderabad", "pune"],
  targetKeywords: ["software engineer", "software development engineer", "sde", "developer", "c++", "c", "python", "embedded", "firmware", "backend", "java"],
  excludedKeywords: ["senior", "sr ", "sr.", "staff", "principal", "manager", "director", "lead", "architect", "1-3", "1 to 3", "2+", "3+"],
};
const india = { ...software, country: 'IN' };

function company(name, category, industry, domain, ats, careerUrl, config, careerPage = careerUrl) {
  return {
    name, category, industry, ats, careerUrl, careerPage, active: true,
    logo: 'https://logo.clearbit.com/' + domain,
    scraperType: ['custom', 'ibm'].includes(ats) ? 'html' : 'api',
    scraperConfig: structuredClone(config),
  };
}

function board(name, category, industry, domain, ats, id, filters, link) {
  const pages = {
    greenhouse: 'https://job-boards.greenhouse.io/',
    ashby: 'https://jobs.ashbyhq.com/',
    lever: 'https://jobs.lever.co/',
    smartrecruiters: 'https://careers.smartrecruiters.com/',
  };
  const feeds = {
    greenhouse: 'https://boards-api.greenhouse.io/v1/boards/' + id + '/jobs?content=true',
    ashby: 'https://api.ashbyhq.com/posting-api/job-board/' + id,
    lever: 'https://api.lever.co/v0/postings/' + id + '?mode=json',
    smartrecruiters: 'https://api.smartrecruiters.com/v1/companies/' + id + '/postings',
  };
  return company(name, category, industry, domain, ats, link || pages[ats] + id, { ...filters, apiUrl: feeds[ats] });
}

function workday(name, category, industry, domain, host, site, options = {}) {
  const origin = 'https://' + host + '.myworkdayjobs.com';
  const siteUrl = origin + '/' + site;
  const apiUrl = origin + '/wday/cxs/' + host.split('.')[0] + '/' + site + '/jobs';
  return company(name, category, industry, domain, 'workday', siteUrl, { ...india, siteUrl, apiUrl, ...options });
}

function softwareJobs(name, industry, domain, host, filters) {
  const url = 'https://' + host + '/careers?query=software&location=India';
  return company(name, 'Product', industry, domain, 'pcsx', url, {
    ...filters, domain, keywords: 'software', location: 'India',
  });
}

module.exports = [
  // pcsx
  softwareJobs("Infineon Technologies", "Semiconductor / Tech", "infineon.com", "jobs.infineon.com", chips),
  softwareJobs("Microsoft", "Big Tech", "microsoft.com", "apply.careers.microsoft.com", software),
  softwareJobs("Netflix", "Big Tech", "netflix.com", "explore.jobs.netflix.net", software),
  softwareJobs("Qualcomm", "Big Tech", "qualcomm.com", "careers.qualcomm.com", software),

  // workday
  workday("Accenture", "Service", "IT consulting", "accenture.com", "accenture.wd103", "AccentureCareers", {
    jobFamily: 'Software Engineering',
    searches: ['0-1 years', '0-2 years', '0-3 years', 'fresher'],
  }),
  workday("Adobe", "Product", "Big Tech", "adobe.wd5.myworkdayjobs.com", "adobe.wd5", "external_experienced"),
  workday("Broadcom", "Product", "Big Tech", "broadcom.wd1.myworkdayjobs.com", "broadcom.wd1", "External_Career"),
  workday("Cadence", "Product", "Semiconductors & EDA", "cadence.com", "cadence.wd1", "External_Careers"),
  workday("Capita", "Service", "Business services", "capita.com", "capita.wd3", "CapitaGlobal"),
  workday("Cisco", "Product", "Big Tech", "jobs.cisco.com", "cisco.wd5", "Cisco_Careers"),
  workday("Intel", "Product", "Big Tech", "jobs.intel.com", "intel.wd1", "External"),
  workday("Mastercard", "Service", "Finance", "mastercard.wd1.myworkdayjobs.com", "mastercard.wd1", "CorporateCareers"),
  workday("NVIDIA", "Product", "Big Tech", "nvidia.wd5.myworkdayjobs.com", "nvidia.wd5", "NVIDIAExternalCareerSite"),
  workday("PayPal", "Service", "Finance", "paypal.wd1.myworkdayjobs.com", "paypal.wd1", "jobs"),
  workday("Postman", "Product", "Developer Tools", "postman.com", "postman.wd108", "careers"),
  workday("PwC India", "Service", "Consulting & Tech", "pwc.in", "pwc.wd3", "Global_Experienced_Careers"),
  workday("Salesforce", "Product", "Big Tech", "salesforce.wd1.myworkdayjobs.com", "salesforce.wd12", "External_Career_Site"),
  workday("Synechron", "Service", "IT consulting", "synechron.com", "synechron.wd1", "SynechronCareers"),
  workday("Thales", "Product", "Aerospace and security", "thalesgroup.com", "thales.wd3", "Careers"),
  workday("Visa", "Service", "Finance", "visa.wd5.myworkdayjobs.com", "visa.wd5", "Visa"),

  // India-based teams and Indian-founded companies
  board("Paytm", "Product", "Payments", "paytm.com", "lever", "paytm", software),
  board("FamApp", "Startup", "Payments", "famapp.in", "lever", "fampay", software),
  board("Mindtickle", "Product", "Sales software", "mindtickle.com", "lever", "mindtickle", software),
  board("Wayground", "Product", "Education", "wayground.com", "lever", "Wayground", software),
  board("HackerRank", "Product", "Developer tools", "hackerrank.com", "greenhouse", "hackerrank", software),
  board("Zenoti", "Product", "Business software", "zenoti.com", "greenhouse", "zenoti", software),
  board("HighRadius", "Product", "Financial software", "highradius.com", "greenhouse", "highradius", software),
  board("Prodigal", "Startup", "Financial technology", "prodigaltech.com", "greenhouse", "prodigal", software),
  board("Bolna", "Startup", "Voice AI", "bolna.ai", "ashby", "bolna", software),
  board("Refold AI", "Startup", "AI integrations", "refold.ai", "ashby", "refoldai", software),
  board("Meraki Labs", "Startup", "Venture studio", "merakilabs.com", "ashby", "Meraki-Labs", software),
  board("Weekday", "Startup", "Recruiting", "weekday.works", "lever", "weekdayworks", software),

  // greenhouse
  board("Airbnb", "Product", "Travel & Tech", "airbnb.com", "greenhouse", "airbnb", {}, "https://careers.airbnb.com/"),
  board("Airtable", "Product", "Productivity & Low-Code", "airtable.com", "greenhouse", "airtable", {}, "https://airtable.com/careers"),
  board("Anthropic", "Product", "A I", "boards.greenhouse.io", "greenhouse", "anthropic", {}),
  board("Brex", "Service", "Finance", "boards.greenhouse.io", "greenhouse", "brex", engineering),
  board("Cloudflare", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "cloudflare", {}),
  board("Coforge", "Service", "IT consulting", "coforge.com", "greenhouse", "encora10", software),
  board("Coinbase", "Product", "Crypto & Fintech", "coinbase.com", "greenhouse", "coinbase", {}, "https://www.coinbase.com/careers"),
  board("Databricks", "Product", "Data & AI", "databricks.com", "greenhouse", "databricks", {}, "https://www.databricks.com/company/careers"),
  board("Datadog", "Product", "Developer Tools", "www.datadoghq.com", "greenhouse", "datadog", {}, "https://www.datadoghq.com/careers/"),
  board("DigitalOcean", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "digitalocean98", {}),
  board("Discord", "Product", "Communication & Gaming", "discord.com", "greenhouse", "discord", {}, "https://discord.com/careers"),
  board("Druva", "Product", "Data security", "druva.com", "greenhouse", "druva", software),
  board("Duolingo", "Product", "Education", "duolingo.com", "greenhouse", "duolingo", software),
  board("Elastic", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "elastic", {}),
  board("Figma", "Product", "Design Tech", "figma.com", "greenhouse", "figma", {}, "https://www.figma.com/careers"),
  board("GitLab", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "gitlab", engineering),
  board("Glean", "Startup", "Enterprise AI", "glean.com", "greenhouse", "gleanwork", software),
  board("Groww", "Product", "Indian Product", "boards.greenhouse.io", "greenhouse", "groww", {}),
  board("Harness", "Startup", "Developer tools", "harness.io", "greenhouse", "harnessinc", software),
  board("InMobi", "Product", "Indian Product", "boards.greenhouse.io", "greenhouse", "inmobi", {}),
  board("Lyft", "Product", "Transportation & Tech", "lyft.com", "greenhouse", "lyft", {}, "https://www.lyft.com/careers"),
  board("MongoDB", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "mongodb", {}),
  board("Netlify", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "netlify", {}),
  board("New Relic", "Product", "Observability", "newrelic.com", "greenhouse", "newrelic", software),
  board("Okta", "Product", "Developer Tools", "okta.wd1.myworkdayjobs.com", "greenhouse", "okta", engineering),
  board("Pinterest", "Product", "Social & Discovery", "pinterest.com", "greenhouse", "pinterest", {}, "https://www.pinterestcareers.com/"),
  board("Razorpay", "Product", "Indian Product", "razorpay.com", "greenhouse", "razorpaysoftwareprivatelimited", engineering, "https://razorpay.com/jobs/"),
  board("Reddit", "Product", "Social & Community", "reddit.com", "greenhouse", "reddit", {}, "https://www.redditinc.com/careers"),
  board("Robinhood", "Product", "Fintech", "robinhood.com", "greenhouse", "robinhood", {}, "https://robinhood.com/careers"),
  board("Roblox", "Product", "Gaming & Meta", "roblox.com", "greenhouse", "roblox", {}, "https://careers.roblox.com/"),
  board("Rubrik", "Product", "Zero Trust Data Security", "rubrik.com", "greenhouse", "rubrik", {}),
  board("Samsara", "Product", "IoT", "samsara.com", "greenhouse", "samsara", software),
  board("Scale AI", "Product", "A I", "boards.greenhouse.io", "greenhouse", "scaleai", {}),
  board("Stripe", "Service", "Finance", "stripe.com", "greenhouse", "stripe", engineering, "https://stripe.com/jobs/search"),
  board("Sumo Logic", "Product", "Cloud monitoring", "sumologic.com", "greenhouse", "sumologic", software),
  board("Together AI", "Product", "A I", "jobs.lever.co", "greenhouse", "togetherai", {}),
  board("Tower Research Capital", "Fintech / HFT", "High-Frequency Trading", "tower-research.com", "greenhouse", "towerresearchcapital", {}),
  board("Twilio", "Product", "Developer Tools", "boards.greenhouse.io", "greenhouse", "twilio", {}),
  board("Valtech", "Service", "Digital consulting", "valtech.com", "greenhouse", "valtech", software),
  board("Vercel", "Product", "Developer Tools", "vercel.com", "greenhouse", "vercel", {}, "https://vercel.com/careers"),
  board("Zscaler", "Product", "Cloud security", "zscaler.com", "greenhouse", "zscaler", software),

  // smartrecruiters
  board("Endava", "Service", "IT consulting", "endava.com", "smartrecruiters", "Endava", india),
  board("Experian", "Product", "Financial data", "experian.com", "smartrecruiters", "Experian", india),
  board("Freshworks", "Product", "Indian Product", "careers.freshworks.com", "smartrecruiters", "Freshworks", {}, "https://careers.freshworks.com/jobs"),
  board("Hitachi Solutions", "Service", "IT consulting", "hitachi-solutions.com", "smartrecruiters", "HitachiSolutions", india),
  board("Sopra Steria", "Service", "IT services", "soprasteria.com", "smartrecruiters", "SopraSteria1", india),
  board("Swiggy", "Product", "Indian Product", "careers.swiggy.com", "smartrecruiters", "Swiggy", {}, "https://careers.swiggy.com/#/"),
  board("Version 1", "Service", "IT consulting", "version1.com", "smartrecruiters", "Version1", india),
  board("Western Digital", "Product", "Hardware & Storage", "westerndigital.com", "smartrecruiters", "WesternDigital", {}, "https://jobs.smartrecruiters.com/WesternDigital"),
  board("Wise", "Product", "Finance", "wise.jobs", "smartrecruiters", "Wise", india, "https://wise.jobs/roles"),

  // ashby
  board("Atlan", "Startup", "Data management", "atlan.com", "ashby", "atlan", software),
  board("Certa", "Product", "B2B SaaS / Risk Management", "certa.ai", "ashby", "certa", software, "https://jobs.ashbyhq.com/certa"),
  board("Cohere", "Product", "A I", "jobs.lever.co", "ashby", "cohere", {}, "https://cohere.com/careers"),
  board("Docker", "Product", "Developer Tools", "boards.greenhouse.io", "ashby", "docker", {}, "https://www.docker.com/careers/"),
  board("ElevenLabs", "Product", "A I", "boards.greenhouse.io", "ashby", "elevenlabs", {}, "https://elevenlabs.io/careers"),
  board("Interview Kickstart", "Product", "EdTech", "interviewkickstart.com", "ashby", "interview-kickstart", software, "https://jobs.ashbyhq.com/interview-kickstart"),
  board("Linear", "Product", "Developer Tools", "linear.app", "ashby", "linear", {}, "https://linear.app/careers"),
  board("Notion", "Product", "Productivity", "notion.com", "ashby", "notion", software),
  board("OpenAI", "Product", "A I", "openai.com", "ashby", "openai", {}, "https://openai.com/careers/search"),
  board("Perplexity AI", "Product", "A I", "jobs.lever.co", "ashby", "perplexity", engineering),
  board("Plaid", "Service", "Finance", "plaid.com", "ashby", "plaid", {}, "https://plaid.com/careers/"),
  board("Plane", "Startup", "Project management", "plane.so", "ashby", "plane", software),
  board("Ramp", "Service", "Finance", "ramp.com", "ashby", "ramp", {}, "https://ramp.com/careers"),
  board("Redis", "Product", "Developer Tools", "boards.greenhouse.io", "ashby", "redis", {}, "https://redis.io/careers/"),
  board("Resend", "Product", "Developer Tools", "resend.com", "ashby", "resend", {}, "https://resend.com/careers"),
  board("Sarvam AI", "Product", "Artificial Intelligence", "sarvam.ai", "ashby", "sarvam", software, "https://jobs.ashbyhq.com/sarvam"),
  board("Snowflake", "Product", "Developer Tools", "careers.snowflake.com", "ashby", "snowflake", engineering),
  board("Supabase", "Product", "Developer Infrastructure", "supabase.com", "ashby", "supabase", {}, "https://jobs.ashbyhq.com/supabase"),
  board("Tekion", "Product", "Indian Product", "boards.greenhouse.io", "ashby", "tekion", engineering),

  // amazon
  company("Amazon", "Product", "Big Tech", "www.amazon.jobs", "amazon",
    "https://www.amazon.jobs/en/search", {
      ...engineering,
      apiUrl: "https://www.amazon.jobs/en/search.json",
      keywords: "software development engineer",
      country: "IN",
      location: "India",
    }),

  // ibm
  company("Confluent", "Product", "Developer Tools", "confluent.io", "ibm",
    "https://www.ibm.com/careers/search?q=confluent", {
      ...engineering,
    }, "https://www.confluent.io/careers/"),

  // lever
  board("CRED", "Product", "Indian Product", "careers.cred.club", "lever", "cred", engineering, "https://careers.cred.club/"),
  board("Hevo Data", "Startup", "Data integration", "hevodata.com", "lever", "hevodata", software),
  board("Meesho", "Product", "Indian Product", "meesho.io", "lever", "meesho", engineering, "https://meesho.io/jobs"),
  board("Palantir", "Product", "Big Data & Defense", "palantir.com", "lever", "palantir", {}, "https://jobs.lever.co/palantir"),
  board("Zeta", "Product", "Fintech", "zeta.tech", "lever", "zeta", {}, "https://jobs.lever.co/zeta"),

  // api
  company("Thoughtworks", "Service", "Consulting & Tech", "thoughtworks.com", "api",
    "https://www.thoughtworks.com/careers", {
      apiUrl: "https://www.thoughtworks.com/rest/careersv2/jobs",
      listPath: "jobs",
      applyUrlBase: "https://www.thoughtworks.com/careers/jobs",
      fields: {"jobId":"sourceSystemId", "title":"name", "location":"location", "country":"country", "department":"role", "function":"locationType"},
    }),

  // custom
  company("Atlabs", "Product", "Artificial Intelligence", "atlabs.ai", "custom",
    "https://join.atlabs.ai/", {
      ...software,
      renderTimeoutMs: 20000,
    }),
  company("Predikt", "Product", "FinTech / AI", "predikt.in", "custom",
    "https://predikt.in/careers/", {
      ...software,
    }),
  company("QuickCom", "Product", "Communications SaaS", "quickcom.io", "custom",
    "https://quickcom.io/careers", {
      ...software,
      buttonCards: true,
    }),
];
