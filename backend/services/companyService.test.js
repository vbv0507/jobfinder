jest.mock('../models/Company', () => ({
  findOneAndUpdate: jest.fn(),
  updateMany: jest.fn(),
}));

const Company = require('../models/Company');
const companies = require('../utils/companies');
const { seedCompanies } = require('./companyService');

test('sync retires only old managed seeds and keeps job history', async () => {
  await seedCompanies();
  expect(Company.findOneAndUpdate).toHaveBeenCalledTimes(companies.length);
  expect(Company.updateMany).toHaveBeenCalledTimes(1);
  const [filter, update] = Company.updateMany.mock.calls[0];
  expect(filter.isSeedCompany).toBe(true);
  expect(filter.name.$nin).toEqual(companies.map(c => c.name));
  expect(filter.name.$nin).toContain('Thales');
  expect(filter.name.$nin).not.toContain('Libra AI');
  expect(update).toEqual({ $set: { active: false, isSeedCompany: false } });
});
