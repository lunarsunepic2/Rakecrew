import { estimate } from "./quote.js";

export const myBuilderServices = [
  "General gardening",
  "Garden clearance",
  "Landscaping",
];

export function generalGardeningOption(frequency, workload) {
  const sizes = frequency === "One-off"
    ? { small: "One-off small", large: "One-off large" }
    : { small: "Small ongoing", large: "Large ongoing" };
  return sizes[workload];
}

export function recommendMyBuilder({ garden, scope, size }, workloadAnswer, serviceOverride) {
  const mainWork = scope.trim().replace(/^(?:please |we need |i need )+/i, "");
  const combinesMaintenance = /\b(?:mow|weed|trim|edge|maintenance)\w*\b/i.test(mainWork);
  if (!serviceOverride && !combinesMaintenance && /^(?:full |complete )?(?:garden clearance|clear (?:out )?(?:the |an? )?(?:whole |overgrown )?garden|remove (?:all )?(?:garden waste|green waste))/i.test(mainWork)) {
    return { service: "Garden clearance", reason: "Your brief leads with clearing the garden or removing garden waste." };
  }
  if (!serviceOverride && !combinesMaintenance && /^(?:garden redesign|redesign (?:the |my )?garden|landscap(?:e|ing)\b|lay (?:new )?turf|install (?:a |new )?(?:patio|decking|garden path))/i.test(mainWork)) {
    return { service: "Landscaping", reason: "Your brief leads with redesigning the garden or installing a new feature." };
  }

  const areaAnswer = size.trim().match(/^(?:about |approx\.?\s*)?(\d+(?:\.\d+)?)\s*(?:m²|m2|sq\.?\s*m|square metres?)(?:\s+(?:total|affected))?$/i);
  const measuredArea = Number(areaAnswer?.[1]);
  const area = measuredArea > 0 ? measuredArea : Number(garden.area);
  const { hours } = estimate({ ...garden, area });
  const clearlyHeavy = /\b(?:heavily overgrown|dense brambles|large piles? of (?:garden |green )?waste)\b/i.test(mainWork);
  // Rakecrew uses its per-visit labour estimate to suggest a size. The
  // two-to-three-hour band leaves room for work the configurator cannot see.
  const workload = workloadAnswer || (clearlyHeavy || hours >= 2.5 ? "large" : "small");
  const reason = workloadAnswer
    ? "Based on your answer about the work per visit."
    : clearlyHeavy
      ? "Your brief describes heavier work."
      : `Based on about ${hours.toFixed(1)} hours of work per visit from the area, lawn condition and selected services.`;
  return {
    service: "General gardening",
    workload,
    askWorkload: !clearlyHeavy && hours >= 2 && hours <= 3,
    reason: `${garden.frequency === "One-off" ? "One visit." : `${garden.frequency} visits.`} ${reason}`,
  };
}

export function formatMyBuilderBrief(brief, service, option) {
  const firstBreak = brief.indexOf("\n");
  const selection = option ? `${service} — ${option}` : service;
  return `${brief.slice(0, firstBreak)}\nMyBuilder service: ${selection}${brief.slice(firstBreak)}`;
}
