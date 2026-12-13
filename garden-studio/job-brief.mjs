const extras = {
  weed: "weed removal",
  hedge: "hedge trimming",
  edge: "edging",
  waste: "green waste removal",
  patio: "patio cleaning",
};

export function formatJobBrief({ garden, scope, size, access, timing, date }) {
  const selected = Object.entries(extras)
    .filter(([key]) => garden[key])
    .map(([, label]) => label);
  const preference = {
    flexible: "Flexible",
    asap: "As soon as possible",
    date: `Preferred date ${date}`,
  }[timing];

  return [
    "Garden maintenance request",
    `Work needed: ${scope.trim()}`,
    `Property: ${garden.type}`,
    size.trim()
      ? `Approximate area needing work: ${size.trim()}\nLawn area: ${garden.area} m²`
      : `Approximate lawn area: ${garden.area} m²`,
    `Lawn: ${garden.height} cm grass, ${garden.finish.toLowerCase()} finish`,
    ...(selected.length ? [`Additional services: ${selected.join(", ")}`] : []),
    `Frequency: ${garden.frequency}`,
    `Access and steps: ${access.trim()}`,
    `Start preference: ${preference}. Please confirm availability.`,
  ].join("\n");
}

export function photoError(photos) {
  if (photos.length > 5) return "Choose up to five photos.";
  if (photos.some(({ type }) => !["image/jpeg", "image/png"].includes(type))) {
    return "Choose JPEG or PNG images.";
  }
  return "";
}
