// Sample data. Replace the services, prices, areas and workers with your own.
// Demo rule: a worker is free again this many minutes after getting a job.
export const FREE_AFTER_MINUTES = 5;
export const services = [
  ['Home cleaning', 499], ['Deep cleaning', 2499], ['Plumbing', 299], ['Electrical', 249],
  ['Carpentry', 349], ['AC repair', 599], ['Pest control', 899], ['Painting', 1999],
];
// Orders start from this area. It must be one of the areas below. Positions are approximate.
export const BASE_AREA = 'Kalyan Nagar';
export const areas = [
  ['Kalyan Nagar', 13.028, 77.64], ['HRBR Layout', 13.021, 77.645], ['Kammanahalli', 13.016, 77.638],
  ['Hennur', 13.037, 77.643], ['Horamavu', 13.027, 77.66],
  ['Banaswadi', 13.014, 77.651], ['Hebbal', 13.036, 77.597], ['HSR Layout', 12.912, 77.645],
  ['Indiranagar', 12.978, 77.641], ['Jayanagar', 12.93, 77.583], ['Koramangala', 12.935, 77.624],
  ['Marathahalli', 12.959, 77.697], ['Whitefield', 12.97, 77.75],
];
export const customers = ['Asha Rao', 'Vikram Shah'];
export const workers = [
  ['Ravi Kumar', 'Kammanahalli', 4.8, ['Plumbing', 'Electrical']],
  ['Lakshmi Devi', 'HRBR Layout', 4.9, ['Home cleaning', 'Deep cleaning']],
  ['Imran Khan', 'Banaswadi', 4.6, ['Electrical', 'AC repair']],
  ['Sunita Naik', 'Kalyan Nagar', 4.5, ['Home cleaning', 'Deep cleaning']],
  ['Joseph Mathew', 'Horamavu', 4.7, ['Carpentry', 'Painting']],
  ['Farida Begum', 'Hennur', 4.4, ['Home cleaning', 'Pest control']],
  ['Manoj Gowda', 'Kalyan Nagar', 4.7, ['Plumbing', 'AC repair']],
  ['Deepak Singh', 'Hebbal', 4.3, ['Electrical', 'Carpentry', 'Painting']],
  ['Prakash Shetty', 'Banaswadi', 4.5, ['Plumbing', 'AC repair', 'Pest control']],
  ['Anil Reddy', 'Kammanahalli', 4.6, ['Carpentry', 'Painting', 'Pest control']],
];
// Vendor companies and the workers they own (made-up names).
export const vendors = [
  ['CleanNest Services', ['Lakshmi Devi', 'Sunita Naik', 'Farida Begum']],
  ['QuickFix Repairs', ['Ravi Kumar', 'Imran Khan', 'Manoj Gowda', 'Prakash Shetty']],
  ['HomeCraft Works', ['Joseph Mathew', 'Deepak Singh', 'Anil Reddy']],
];
