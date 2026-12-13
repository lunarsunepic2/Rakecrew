/** @param {string} country */
export function coveredCountry(country) {
  return ["England", "Scotland", "Northern Ireland"].includes(country);
}

const benchmarks = {
  London: ["£38/hr average", "london"],
  Coventry: ["£29/hr average", "coventry"],
  Birmingham: ["£28/hr average", "birmingham"],
  Luton: ["£20–£41/hr listed range", "luton"],
  Southampton: ["£31–£42/hr listed range", "southampton"],
};

/** @param {{ country: string, region: string | null, admin_district: string | null }} location */
export function gardenBenchmark(location) {
  const area = location.region === "London" ? "London" : location.admin_district;
  if (!area || !Object.hasOwn(benchmarks, area) || !coveredCountry(location.country)) return null;
  const [rate, slug] = benchmarks[area];
  return { area, rate, checked: "14 December 2026", url: `https://www.hamuch.com/gardener/near/${slug}` };
}
