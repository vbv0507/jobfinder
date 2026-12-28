const { requiredYears, descriptionText } = require('./pipeline/validationService');
const { getProviders, generate } = require('./aiProviders');
const { classifyDomain } = require('../utils/domains');
const { buildEvaluationPrompt, parseJsonResponse, validateAiResponse } = require('./aiHelpers');
const EvaluationCacheService = require('./evaluationCacheService');

const getText = (job) =>
    [job.title, job.location, job.experience, job.description, job.employmentType]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

function experienceGapTooLarge(required, candidate) {
    return (required >= 3 && candidate < 2) || required - candidate >= 3;
}

// Deterministic Local Heuristic Evaluator
const evaluateJobLocally = (job, profile, reasonPrefix = "AI unavailable") => {
    const text = getText(job);
    let score = 50;
    const missingSkills = [];
    const matchedSkills = [];
    const reasonsFor = [];
    const reasonsAgainst = [];
    
    let domainMismatch = false;
    let experienceMismatch = false;

    const profileSkills = (profile.skills || []).map(s => s.toLowerCase());
    const commonTechs = ["node.js", "express", "mongodb", "react", "python", "java", "aws", "kubernetes", "docker", "sql", "linux", "rest api", "javascript", "c++", "dsa"];
    const requiredSkills = commonTechs.filter(tech => text.includes(tech));
    
    let skillMatches = 0;
    for (const reqSkill of requiredSkills) {
        const found = profileSkills.some(ps => ps.includes(reqSkill) || reqSkill.includes(ps));
        if (found) {
            skillMatches++;
            matchedSkills.push(reqSkill);
        } else {
            missingSkills.push(reqSkill);
        }
    }
    
    const skillOverlapPercentage = requiredSkills.length > 0 ? Math.round((skillMatches / requiredSkills.length) * 100) : 80;
    
    if (skillOverlapPercentage < 40 && requiredSkills.length > 0) {
        score -= 15;
        reasonsAgainst.push(`Low skill overlap (${skillOverlapPercentage}%). Missing: ${missingSkills.join(", ")}`);
    } else if (skillMatches > 0) {
        score += 25;
        reasonsFor.push(`Strong skill match (${skillOverlapPercentage}% overlap)`);
    }

    const jobDomain = classifyDomain(text);
    const excludedDomains = (profile.excludedDomains || []).map(d => d.toUpperCase());
    
    if (excludedDomains.includes(jobDomain)) {
        domainMismatch = true;
        score -= 50;
        reasonsAgainst.push(`Domain mismatch: Role classified as ${jobDomain}, which is excluded by candidate.`);
    } else {
        reasonsFor.push(`Domain (${jobDomain}) is acceptable.`);
    }

    const candExp = parseFloat(profile.yearsOfExperience) || 0;
    const reqExp = requiredYears(job);
    const isSenior = /\b(senior|sr\.?|staff|principal|manager|director|architect|lead)\b/i.test(job.title);
    const isFresherRole = /\b(intern|internship|fresher|new grad|entry level|graduate|trainee|junior|associate|sde-?1|sde-?i|software development engineer i\b)\b/i.test(job.title);

    if (isSenior && !isFresherRole && candExp < 3) {
        score -= 60;
        experienceMismatch = true;
        reasonsAgainst.push("Seniority mismatch: Role is for senior/lead, candidate lacks sufficient experience.");
    } else if (isFresherRole) {
        score += 20;
        reasonsFor.push("Direct entry level / fresher / junior role match.");
    }

    if (experienceGapTooLarge(reqExp, candExp)) {
        experienceMismatch = true;
        reasonsAgainst.push(`Experience mismatch: Requires ${reqExp}+ years, candidate has ${candExp}.`);
    }
    if (experienceMismatch) score = Math.min(score, 30);

    if (score < 0) score = 0;
    if (score > 100) score = 100;
    
    let recommendationLevel = "Weak Match";
    if (score >= 90) recommendationLevel = "Excellent Match";
    else if (score >= 80) recommendationLevel = "Strong Match";
    else if (score >= 60) recommendationLevel = "Moderate Match";
    else if (score <= 39) recommendationLevel = "Reject";
    
    const MATCH_THRESHOLD = Number(process.env.MATCH_THRESHOLD) || 70;
    const suitable = score >= MATCH_THRESHOLD && !domainMismatch && !experienceMismatch;

    return {
        score,
        confidence: "Low",
        suitable,
        recommendationLevel,
        reason: `${reasonPrefix}; local scoring yielded ${score}.`,
        primaryReasons: [...reasonsFor, ...reasonsAgainst],
        reasonsFor,
        reasonsAgainst,
        matchedSkills,
        missingSkills,
        skillOverlapPercentage,
        domainMismatch,
        jobDomain,
        domainExplanation: `Domain classified locally as ${jobDomain}.`,
        experienceMismatch,
        scoringBreakdown: {
            roleMatch: skillMatches * 10,
            skillsMatch: skillOverlapPercentage,
            experienceMatch: experienceMismatch ? 0 : 80,
            domainMatch: domainMismatch ? 0 : 80,
            locationMatch: 100
        },
        roleMatch: recommendationLevel,
        recommendation: suitable ? "Consider applying" : "Reject",
        evaluatedBy: "Local",
        provider: "local",
        model: "heuristic",
        fallbackCount: 1,
        fallbackReason: reasonPrefix,
        evaluationMetrics: {
            provider: "Local",
            durationMs: 0,
            fallbackCount: 1,
            failureReason: reasonPrefix
        }
    };
};

// Each key gets at most one attempt per job. Start with a different key next time.
const nextKey = { gemini: 0, groq: 0 };
const cooldown = new Map();

async function evaluateJob(job, profile, aiState = {}) {
    const startTime = Date.now();
    const providerChain = [];
    const attemptLogs = {};
    let fallbackCount = 0;
    let failureReason = 'Cloud AI evaluation unavailable';
    const providers = getProviders();
    for (const { id, enabled, keys } of providers) {
        aiState[id] ??= { available: true, requests: 0, success: 0, failed: 0 };
        if (!enabled || !keys.length) aiState[id].reason = enabled ? 'No keys configured' : 'Disabled';
    }
    aiState.local ??= { requests: 0, success: 0, failed: 0 };

    // Direct evaluations must also reject hard requirements before a cached or AI score.
    const minimum = requiredYears(job);
    const candidate = Number(profile.yearsOfExperience) || 0;
    if (experienceGapTooLarge(minimum, candidate)) {
        return evaluateJobLocally(job, profile, `Requires ${minimum}+ years experience`);
    }

    const cached = EvaluationCacheService.getCachedEvaluation(job, profile);
    if (cached) return { ...cached, evaluationTimeMs: 0, providerChain: ['MemoryCache'] };

    const description = descriptionText(job.description);
    const prompt = buildEvaluationPrompt({ ...job, description: description.slice(0, 12000) }, profile);
    for (const provider of providers) {
        const { id, name, keys, enabled, model } = provider;
        const stats = aiState[id];
        if (!enabled || !keys.length || stats.available === false) continue;

        const first = nextKey[id];
        nextKey[id] = (first + 1) % keys.length;
        for (let i = 0; i < keys.length; i++) {
            const index = (first + i) % keys.length;
            const key = keys[index];
            if (cooldown.get(key) > Date.now()) continue;

            providerChain.push(name + '_Key_' + (index + 1));
            stats.requests = (stats.requests || 0) + 1;
            try {
                const text = await generate(provider, key, prompt, true);
                const analysis = validateAiResponse(parseJsonResponse(text), name);
                const requirements = analysis.mandatoryRequirements.join(". ");
                const years = requiredYears({ description: "Requirements: " + requirements });
                if (analysis.experienceMismatch === true || analysis.experienceMismatch === "true" || experienceGapTooLarge(years, candidate)) {
                    analysis.score = Math.min(analysis.score, 30);
                    analysis.suitable = false;
                    analysis.experienceMismatch = true;
                    analysis.recommendation = "Reject";
                    analysis.recommendationLevel = "Reject";
                    analysis.roleMatch = "Reject";
                    analysis.reason = years
                        ? `Experience mismatch: requires ${years}+ years, candidate has ${candidate}.`
                        : "Experience mismatch reported by the evaluator.";
                }
                stats.success = (stats.success || 0) + 1;
                stats.reason = null;
                const result = {
                    ...analysis, evaluatedBy: name, provider: id, model,
                    jobDomain: analysis.jobDomain || classifyDomain(getText(job)),
                    evaluationTimeMs: Date.now() - startTime, fallbackCount, providerChain,
                    attemptLogs: { ...attemptLogs, [id]: 'Success' }, verificationStatus: 'verified',
                };
                EvaluationCacheService.setCachedEvaluation(job, profile, result);
                return result;
            } catch (error) {
                stats.failed = (stats.failed || 0) + 1;
                attemptLogs[id] = 'Failed';
                failureReason = name + ': ' + (error.status || 'request or response error');
                stats.reason = failureReason;
                if ([401, 402, 403, 429].includes(error.status)) cooldown.set(key, Date.now() + 30000);
                if (error.status === 404) break;
            }
        }
        if (attemptLogs[id]) {
            fallbackCount++;
            aiState[id + 'Fallbacks'] = (aiState[id + 'Fallbacks'] || 0) + 1;
        }
    }

    if (process.env.ENABLE_LOCAL_MATCH_FALLBACK !== 'false' && !aiState.local.disabled) {
        const result = evaluateJobLocally(job, profile, failureReason);
        aiState.local.requests++;
        aiState.local.success++;
        result.evaluationMetrics.durationMs = Date.now() - startTime;
        result.evaluationMetrics.fallbackCount = fallbackCount + 1;
        return {
            ...result, evaluationTimeMs: result.evaluationMetrics.durationMs,
            fallbackCount: fallbackCount + 1, providerChain: [...providerChain, 'Local'],
            attemptLogs: { ...attemptLogs, local: 'Success' },
        };
    }

    return {
        score: 0,
        confidence: "Low",
        suitable: false,
        scoringBreakdown: {
            roleMatch: 0,
            skillsMatch: 0,
            experienceMatch: 0,
            domainMatch: 0,
            locationMatch: 0
        },
        domainMismatch: false,
        domainExplanation: "Evaluation failed",
        experienceMismatch: false,
        primaryReasons: [failureReason || "AI evaluation failed"],
        reason: failureReason || "AI evaluation failed",
        missingSkills: [],
        roleMatch: "Unknown",
        experienceMatch: "Unknown",
        recommendation: "Not Evaluated",
        errorCode: "QUOTA_EXCEEDED",
        evaluatedBy: "None",
        provider: "unknown",
        model: "unknown",
        evaluationTimeMs: Date.now() - startTime,
        fallbackCount,
        fallbackReason: failureReason || "AI evaluation failed",
        providerChain,
        attemptLogs
    };
};

module.exports = {
    evaluateJob,
    evaluateJobLocally
};
