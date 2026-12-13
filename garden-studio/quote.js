// All money in pence, per visit. Existing rates are provisional cost inputs.
const hourly = 3500;
const minimum = 3500;
const disposal = 2000;
const markupPercent = 20;

export function priceFromCost(costPence) {
  if (
    !Number.isSafeInteger(costPence) ||
    costPence < 0 ||
    !Number.isSafeInteger(costPence * (100 + markupPercent))
  )
    throw new RangeError("Expected a non-negative booking cost in whole pence");
  return Math.round((costPence * (100 + markupPercent)) / 100);
}

export function estimate(job, rates = { hourly, minimum, disposal }) {
  // Work in thousandths of an hour to avoid float errors at half-penny boundaries.
  const perMetre = job.height < 10 ? 7 : job.height < 25 ? 12 : 24;
  const time =
    400 +
    job.area * perMetre +
    (job.weed ? 800 : 0) +
    (job.hedge ? 800 : 0) +
    (job.edge ? 250 : 0) +
    (job.waste ? 250 : 0) +
    (job.patio ? 1000 : 0) +
    (job.finish === "Striped" ? 150 : 0);
  const cost = Math.max(
    rates.minimum,
    Math.round((time * rates.hourly) / 1000) + (job.waste ? rates.disposal : 0),
  );
  return {
    hours: time / 1000,
    pricePence: job.type === "Commercial" ? null : priceFromCost(cost),
  };
}
