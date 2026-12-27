const GreenhouseAdapter = require('./providers/Priority1/GreenhouseAdapter');
const LeverAdapter = require('./providers/Priority1/LeverAdapter');
const AshbyAdapter = require('./providers/Priority1/AshbyAdapter');
const WorkdayAdapter = require('./providers/Priority1/WorkdayAdapter');
const SmartRecruitersAdapter = require('./providers/Priority1/SmartRecruitersAdapter');
const AmazonAdapter = require('./providers/Priority1/AmazonAdapter');
const EightfoldAdapter = require('./providers/Priority1/EightfoldAdapter');
const PositionSearchAdapter = require('./providers/Priority1/PositionSearchAdapter');
const IbmAdapter = require('./providers/Priority2/IbmAdapter');
const PlaywrightNetworkAdapter = require('./providers/Priority2/PlaywrightNetworkAdapter');
const OfficialApiAdapter = require('./providers/Fallback/OfficialApiAdapter');
const LightweightHtmlAdapter = require('./providers/Fallback/LightweightHtmlAdapter');

class AdapterFactory {
  /**
   * Evaluates company ATS configuration and returns the appropriate adapter instance.
   * Priority: Official ATS -> Official API -> HTML Fallback
   */
  static getAdapter(company) {
    const ats = (company.ats || '').toLowerCase();

    if (company.adapter === 'OfficialApiAdapter') return new OfficialApiAdapter(company);
    if (company.adapter === 'LightweightHtmlAdapter') return new LightweightHtmlAdapter(company);

    switch (ats) {
      case 'greenhouse':
        return new GreenhouseAdapter(company);
      case 'lever':
        return new LeverAdapter(company);
      case 'ashby':
        return new AshbyAdapter(company);
      case 'workday':
      case 'workday-csrf':
        return new WorkdayAdapter(company);
      case 'smartrecruiters':
        return new SmartRecruitersAdapter(company);
      case 'amazon':
        return new AmazonAdapter(company);
      case 'eightfold':
        return new EightfoldAdapter(company);
      case 'pcsx':
      case 'netflix':
      case 'infineon':
        return new PositionSearchAdapter(company);
      case 'ibm':
        return new IbmAdapter(company);
      case 'playwright-network':
        return new PlaywrightNetworkAdapter(company);
      case 'api':
      case 'officialapi':
        return new OfficialApiAdapter(company);
      case 'custom':
      default:
        // Use the fallback chain entry point (starting with HTML for custom logic)
        return new LightweightHtmlAdapter(company);
    }
  }

  static getNetworkSignatures() {
    return [
      ...GreenhouseAdapter.NetworkSignatures,
      ...LeverAdapter.NetworkSignatures,
      ...AshbyAdapter.NetworkSignatures,
      ...WorkdayAdapter.NetworkSignatures,
      ...SmartRecruitersAdapter.NetworkSignatures
    ];
  }
}

module.exports = AdapterFactory;
