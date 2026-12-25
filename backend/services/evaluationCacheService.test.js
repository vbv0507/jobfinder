const {
  getCachedEvaluation,
  setCachedEvaluation,
} = require("./evaluationCacheService");

describe("evaluationCacheService", () => {
  it("returns a cached result for the same job and profile", () => {
    const job = { title: "Test Engineer", description: "Unique evaluation cache test" };
    const profile = { profileVersion: "cache-test-profile" };
    const analysis = { score: 82, suitable: true };

    expect(getCachedEvaluation(job, profile)).toBeNull();

    setCachedEvaluation(job, profile, analysis);

    expect(getCachedEvaluation(job, profile)).toEqual(analysis);
  });

  it("expires cached results after their TTL", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const job = { title: "Expiring Engineer", description: "Unique TTL cache test" };
    const profile = { profileVersion: "cache-ttl-test-profile" };
    const analysis = { score: 74, suitable: true };

    setCachedEvaluation(job, profile, analysis, 1000);
    jest.advanceTimersByTime(1001);

    expect(getCachedEvaluation(job, profile)).toBeNull();

    jest.useRealTimers();
  });
});
