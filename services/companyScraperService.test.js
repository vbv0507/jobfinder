jest.mock("./ats/AdapterFactory", () => ({
  getAdapter: jest.fn(),
}));

const AdapterFactory = require("./ats/AdapterFactory");
const { scrapeCompanies } = require("./companyScraperService");

describe("scrapeCompanies", () => {
  beforeEach(() => {
    AdapterFactory.getAdapter.mockReset();
  });

  it("scrapes company records sequentially and continues after a failure", async () => {
    const calls = [];
    let activeScrapes = 0;
    let maxActiveScrapes = 0;
    AdapterFactory.getAdapter.mockImplementation((company) => ({
      searchJobs: async () => {
        calls.push(company.name);
        activeScrapes += 1;
        maxActiveScrapes = Math.max(maxActiveScrapes, activeScrapes);
        try {
          await new Promise((resolve) => setTimeout(resolve, 5));
          if (company.name === "Broken Co") {
            throw new Error("Scrape failed");
          }
          return [{ title: "Engineer" }];
        } finally {
          activeScrapes -= 1;
        }
      },
    }));

    const results = await scrapeCompanies([
      { name: "First Co", careerUrl: "https://first.example/careers" },
      { name: "Broken Co", careerUrl: "https://broken.example/careers" },
      { name: "Last Co", careerUrl: "https://last.example/careers" },
    ]);

    expect(calls).toEqual(["First Co", "Broken Co", "Last Co"]);
    expect(maxActiveScrapes).toBe(1);
    expect(results.map((result) => result.error)).toEqual([null, "Scrape failed", null]);
    expect(results[0].jobs).toEqual([{ title: "Engineer" }]);
    expect(AdapterFactory.getAdapter).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ ats: "custom" }),
    );
  });

  it("reports invalid company records without stopping the batch", async () => {
    AdapterFactory.getAdapter.mockReturnValue({
      searchJobs: async () => [],
    });

    const results = await scrapeCompanies([
      { careerUrl: "https://missing-name.example/careers" },
      { name: "Valid Co", careerUrl: "https://valid.example/careers" },
    ]);

    expect(results[0].error).toBe("Company name is required");
    expect(results[1].error).toBeNull();
    expect(AdapterFactory.getAdapter).toHaveBeenCalledTimes(1);
  });
});
