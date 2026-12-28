const buildEvaluationPrompt = (job, profile) => `
You are an expert Technical Recruiter and ATS Analyzer. Your task is to critically evaluate whether this candidate is a strong match for the job. Do not be overly optimistic.

========================
CANDIDATE PROFILE
========================

Career Stage: ${profile.careerStage || "Not specified"}
Years of Experience: ${profile.yearsOfExperience || 0}
Preferred Locations: ${(profile.preferredLocations || ["India", "Remote"]).join(", ")}
Preferred Domains: ${(profile.preferredDomains || []).join(", ")}
Excluded Domains: ${(profile.excludedDomains || []).join(", ")}

Graduation Year:
${profile.graduationYear}

Candidate Skills:
${profile.skills.join(", ")}

========================
JOB DETAILS
========================

Title: ${job.title}
Location: ${job.location}

Description:
${job.description}

========================
MANDATORY REQUIREMENT EXTRACTION (DO THIS FIRST)
========================
Before scoring, extract the following from the Job Details. Include only stated requirements in mandatoryRequirements. Leave it empty if none are stated.
1. Required Years of Experience (e.g., "5+ years", "0-2 years")
2. Mandatory Skills/Technologies (e.g., "Kubernetes, Linux, Python")
3. Required Domains
4. Keywords like "Must Have", "Required", "Minimum Qualifications"

========================
EVALUATION RULES (MULTI-STAGE)
========================

STAGE 0: CLOSED/FILLED/REMOVED DETECTION (HARD CONSTRAINT)
- If the job description explicitly states that the role is 'closed', 'filled', 'no longer accepting applications', or 'removed', set 'isClosed': true.
- If it is closed, set the score to 0, recommendationLevel to 'Reject', and reason to 'Job is closed or filled'. Reject immediately.

STAGE 0.5: LOCATION MISMATCH (HARD CONSTRAINT)
- Candidate Preferred Locations: ${(profile.preferredLocations || ["India", "Remote"]).join(", ")}.
- If the Job Location is in a foreign country (e.g. Mexico, United States, Canada, UK, Europe, Singapore, etc.) and is NOT remote or located in India, the candidate cannot work there without authorization. Set score <= 30, recommendationLevel to 'Reject', and reason to 'Location Mismatch: Role is located in a foreign country/territory'. Reject immediately.

STAGE 0.75: ROLE FAMILY (HARD CONSTRAINT)
- The candidate is targeting software-engineering roles only: ${(profile.roleAllowlist || profile.preferredRoles || []).join(", ")}.
- Reject job titles outside that family. A generic word such as "Engineer" or "Intern" is not enough.
- Explicitly reject Data Scientist, Data Science, Data Analyst, Data Analytics, Business Analyst, Business Intelligence, Data Engineer, Research Analyst, Quant Analyst, and Statistician roles.
- This candidate may match AI Engineer, Applied AI Engineer, AI Systems Developer, or LLM Engineer roles, but not data-science or data-analytics roles.
- For a role-family mismatch, set score <= 20, suitable to false, recommendationLevel to 'Reject', and explain that the job is outside the candidate's software-engineering focus. Reject immediately.

STAGE 1: EXPERIENCE MISMATCH (HARD CONSTRAINT)
- Experience must be treated as a STRICT HARD CONSTRAINT.
- Candidate Years of Experience: ${profile.yearsOfExperience || 0} (${profile.careerStage || "Fresher"}).
- If candidate is a Fresher / 0-1 years experience AND the Job requires 3+ years of non-internship professional experience:
  - The candidate is NOT eligible for this seniority level.
  - Final score MUST NOT exceed 30.
  - Set 'recommendationLevel' to 'Reject'.
  - Set 'suitable' to false.
  - Set 'experienceMismatch' to true.
  - Set reason to 'Experience Mismatch: Role requires 3+ years professional experience while candidate is a fresher/new grad.' Reject immediately.
- Recognize senior / experienced titles (Senior, SDE II, SDE 2, Staff, Lead, Principal, Architect, Manager, Director, Production Engineer, Site Reliability Engineer, Platform Engineer, Infrastructure Engineer). If the role implies seniority (e.g. SDE II or requires 2+ to 3+ years) and the candidate is junior/fresher, apply SEVERE penalties (score < 35, Reject).
- Experience Gap Penalty:
  - Gap <= 1 year: 0 penalty
  - Gap 2 years: -30 penalty (if candidate has 0 exp and role requires 2+ years, score cannot exceed 50)
  - Gap >= 3 years: Reject immediately (score <= 30)

STAGE 2: MANDATORY SKILL MATCHING
- Compare Candidate Skills vs Extracted Mandatory Skills.
- Treat Keywords ("Required", "Must Have") as hard constraints.
- Calculate skill overlap percentage. Example: If Candidate has 2 out of 10 required skills, overlap is 20%.
- If skill overlap is < 40% for mandatory tech stacks, apply strong penalty.

STAGE 3: DOMAIN CLASSIFICATION
- Classify the job into a primary domain (Backend, Frontend, Full Stack, Data Engineering, ML, AI, DevOps, Cloud, Platform Engineering, SRE, Cyber Security, etc.).
- If Candidate Domain differs significantly from Job Domain (e.g., Backend candidate vs Production Engineering role), apply penalty.

STAGE 4: SCORING & RECOMMENDATION
Calculate the final score based on penalties.
Determine Recommendation Level:
- Excellent Match (90-100)
- Strong Match (80-89)
- Moderate Match (60-79)
- Weak Match (40-59)
- Reject (0-39)

Never ignore experience. Never ignore mandatory skills. Never inflate score because the company is famous.

========================
RESPONSE FORMAT
========================
Return ONLY valid JSON using this exact schema. DO NOT return markdown, explanations, or code blocks.

{
  "score": 0,
  "confidence": "High|Medium|Low",
  "suitable": true|false,
  "reason": "One sentence summary of the decision",
  "recommendation": "Final Recommendation (e.g. Reject|Proceed)",
  "isClosed": true|false,
  "recommendationLevel": "Excellent Match|Strong Match|Moderate Match|Weak Match|Reject",
  "scoringBreakdown": {
    "roleMatch": 0,
    "skillsMatch": 0,
    "experienceMatch": 0,
    "domainMatch": 0,
    "locationMatch": 0
  },
  "domainMismatch": true|false,
  "domainExplanation": "Explain domain alignment or penalty",
  "jobDomain": "Primary Domain",
  "experienceMismatch": true|false,
  "roleMatch": "Strong|Moderate|Weak|Reject",
  "skillOverlapPercentage": 0,
  "matchedSkills": ["Skill 1", "Skill 2"],
  "missingSkills": ["Missing Skill 1", "Missing Skill 2"],
  "strengths": ["Strong domain knowledge", "Meets experience requirements"],
  "weaknesses": ["Lacks cloud experience", "No mention of Redis"],
  "mandatoryRequirements": [],
  "optionalRequirements": ["Nice to have AWS", "Nice to have React"],
  "reasonsFor": ["Reason 1 FOR candidate", "Reason 2 FOR candidate"],
  "reasonsAgainst": ["Reason 1 AGAINST candidate", "Reason 2 AGAINST candidate"],
  "primaryReasons": ["Combined reasoning point 1", "Combined reasoning point 2"]
}
`;

const parseJsonResponse = (value = "") => {
    try {
        return JSON.parse(
            value
                .trim()
                .replace(/```json/g, "")
                .replace(/```/g, "")
                .trim(),
        );
    } catch (e) {
        return { error: "Failed to parse JSON" };
    }
};

const validateAiResponse = (parsed, providerName) => {
    if (!parsed || typeof parsed !== "object" || parsed.error) {
        throw new Error(`Invalid JSON response from ${providerName}`);
    }
    if (parsed.score === undefined || parsed.score === null || isNaN(parseInt(parsed.score))) {
        throw new Error(`Score is missing or invalid from ${providerName}`);
    }

    // Gracefully recover reason from alternate fields if missing or blank
    if (!parsed.reason || typeof parsed.reason !== "string" || parsed.reason.trim() === "") {
        parsed.reason = parsed.reasoning || 
            (Array.isArray(parsed.primaryReasons) && parsed.primaryReasons.length > 0 ? parsed.primaryReasons.join(". ") : null) ||
            (Array.isArray(parsed.reasonsAgainst) && parsed.reasonsAgainst.length > 0 ? parsed.reasonsAgainst.join(". ") : null) ||
            (Array.isArray(parsed.reasonsFor) && parsed.reasonsFor.length > 0 ? parsed.reasonsFor.join(". ") : null) ||
            parsed.domainExplanation ||
            (parsed.suitable ? "Matches candidate profile requirements." : "Does not meet candidate criteria.");
    }
    parsed.score = parseInt(parsed.score);
    parsed.isClosed = parsed.isClosed === true;
    
    // Ensure new fields have defaults
    parsed.matchedSkills = Array.isArray(parsed.matchedSkills) ? parsed.matchedSkills : [];
    parsed.missingSkills = Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [];
    parsed.strengths = Array.isArray(parsed.strengths) ? parsed.strengths : [];
    parsed.weaknesses = Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [];
    parsed.mandatoryRequirements = Array.isArray(parsed.mandatoryRequirements) ? parsed.mandatoryRequirements : [];
    parsed.optionalRequirements = Array.isArray(parsed.optionalRequirements) ? parsed.optionalRequirements : [];
    parsed.reasonsFor = Array.isArray(parsed.reasonsFor) ? parsed.reasonsFor : [];
    parsed.reasonsAgainst = Array.isArray(parsed.reasonsAgainst) ? parsed.reasonsAgainst : [];
    parsed.primaryReasons = Array.isArray(parsed.primaryReasons) ? parsed.primaryReasons : [];
    parsed.skillOverlapPercentage = typeof parsed.skillOverlapPercentage === "number" ? parsed.skillOverlapPercentage : 0;
    parsed.recommendationLevel = parsed.recommendationLevel || "Moderate Match";
    parsed.roleMatch = parsed.roleMatch || parsed.recommendationLevel || "Moderate";
    
    return parsed;
};

module.exports = {
    buildEvaluationPrompt,
    parseJsonResponse,
    validateAiResponse
};
