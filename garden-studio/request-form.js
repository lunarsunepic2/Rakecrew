import { formatJobBrief, photoError } from "./job-brief.mjs";
import { formatMyBuilderBrief, generalGardeningOption, myBuilderServices, recommendMyBuilder } from "./mybuilder.mjs";

export function bindRequestForm(readGarden, gardenFields, { readPostcode, readCoverage, onlineRequests }) {
  const field = (name) => document.getElementById(`request-${name}`);
  const form = field("form");
  const review = field("review");
  const scope = field("scope");
  const access = field("access");
  const timing = field("timing");
  const date = field("date");
  const photos = field("photos");
  const preview = field("photo-preview");
  const brief = field("brief");
  const status = field("copy-status");
  const service = field("service");
  const option = field("option");
  const workload = field("workload");
  let photoUrls = [];
  let reviewedIntake;
  let serviceOverride = "";
  let optionOverride = "";
  let submission;
  let sending = false;
  let recorded = false;
  const sendForm = field("send-form");
  const sendButton = field("send");
  const sendStatus = field("send-status");
  sendForm.hidden = !onlineRequests;
  field("static-note").hidden = onlineRequests;

  for (const label of myBuilderServices) service.add(new Option(label, label));

  function updateBrief() {
    const recommendation = recommendMyBuilder(reviewedIntake, workload.value, serviceOverride);
    service.value = serviceOverride || recommendation.service;
    const general = service.value === "General gardening";
    field("workload-field").hidden = !general || !recommendation.askWorkload;
    field("option-field").hidden = !general;
    option.value = optionOverride || generalGardeningOption(
      reviewedIntake.garden.frequency, recommendation.workload || "small",
    );
    field("service-reason").textContent = general && optionOverride
      ? "Using your gardening option."
      : serviceOverride
        ? `Using your service selection.${general ? ` ${recommendation.reason}` : ""}`
        : recommendation.reason;
    brief.value = formatMyBuilderBrief(
      formatJobBrief(reviewedIntake), service.value, general ? option.value : "",
    );
    status.textContent = "";
  }

  service.addEventListener("change", () => {
    serviceOverride = service.value;
    updateBrief();
  });
  option.addEventListener("change", () => {
    optionOverride = option.value;
    updateBrief();
  });
  workload.addEventListener("change", () => {
    optionOverride = "";
    updateBrief();
  });

  function updateDate() {
    const needsDate = timing.value === "date";
    field("date-field").hidden = !needsDate;
    date.disabled = !needsDate;
    date.required = needsDate;
  }

  function editRequest({ moveFocus = true } = {}) {
    if (submission) return;
    form.hidden = false;
    review.hidden = true;
    brief.value = "";
    status.textContent = "";
    photoUrls.forEach((url) => URL.revokeObjectURL(url));
    photoUrls = [];
    preview.replaceChildren();
    if (moveFocus) scope.focus();
  }

  updateDate();
  timing.addEventListener("change", updateDate);
  for (const input of [scope, access]) {
    input.addEventListener("input", () => input.setCustomValidity(""));
  }
  photos.addEventListener("change", () => photos.setCustomValidity(photoError([...photos.files])));
  field("edit").addEventListener("click", () => editRequest());
  gardenFields.forEach((input) => input.addEventListener("input", () => {
    if (!review.hidden) editRequest({ moveFocus: false });
  }));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    scope.setCustomValidity(scope.value.trim() ? "" : "Describe the work you need.");
    access.setCustomValidity(access.value.trim() ? "" : "Describe access and any steps.");
    const selectedPhotos = [...photos.files];
    photos.setCustomValidity(photoError(selectedPhotos));
    if (!form.reportValidity()) return;

    reviewedIntake = {
      garden: readGarden(),
      scope: scope.value,
      size: field("size").value,
      access: access.value,
      timing: timing.value,
      date: date.value,
    };
    workload.value = "";
    serviceOverride = "";
    optionOverride = "";
    updateBrief();
    const coverage = readCoverage();
    sendButton.disabled = coverage?.covered === false || coverage?.requestsEnabled === false;
    sendStatus.textContent = coverage?.covered === false
      ? "Rakecrew’s garden service excludes this postcode."
      : coverage?.requestsEnabled === false
        ? "Online requests are temporarily unavailable. Contact customer support for help."
        : !readPostcode()
        ? "Enter your postcode above before sending."
        : "";

    for (const photo of selectedPhotos) {
      const item = document.createElement("li");
      const image = document.createElement("img");
      const url = URL.createObjectURL(photo);
      photoUrls.push(url);
      image.src = url;
      image.alt = "";
      item.append(image, photo.name);
      preview.append(item);
    }

    form.hidden = true;
    review.hidden = false;
    field("review-heading").focus();
  });

  sendForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!onlineRequests || sending) return;
    if (!submission) {
      const postcode = readPostcode();
      if (!postcode) {
        sendStatus.textContent = "Enter your postcode above before sending.";
        document.getElementById("postcode").focus();
        return;
      }
      submission = {
        ...reviewedIntake,
        postcode,
        requestId: crypto.randomUUID(),
        name: field("contact-name").value.trim(),
        email: field("contact-email").value.trim(),
        emailCopy: field("email-copy").checked,
        service: service.value,
        option: service.value === "General gardening" ? option.value : "",
      };
    }

    sending = true;
    sendButton.disabled = true;
    sendStatus.textContent = "Sending your request…";
    try {
      const response = await fetch("/api/garden-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(submission),
      });
      const result = await response.json();
      if (!response.ok) {
        if (!recorded && (response.status === 400 || response.status === 409 || result.recorded === false)) {
          submission = undefined;
        }
        sendStatus.textContent = result.error || "Unable to confirm sending. Try again from this review.";
        return;
      }
      recorded = true;
      sendStatus.textContent = result.emailPending
        ? `Request received. Email delivery is pending. Reference ${result.reference}.`
        : `Request received. Reference ${result.reference}. We’ll confirm availability by email.`;
      sendButton.textContent = "Retry email delivery";
      sendButton.hidden = !result.emailPending;
    } catch {
      sendStatus.textContent = "Unable to confirm sending. Try again from this review to keep the same reference.";
    } finally {
      sending = false;
      sendButton.disabled = false;
      field("edit").disabled = Boolean(submission);
      field("manual").hidden = Boolean(submission);
      for (const control of [service, option, workload, field("contact-name"), field("contact-email"), field("email-copy")]) {
        control.disabled = Boolean(submission);
      }
    }
  });

  field("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(brief.value);
      status.textContent = "Brief copied. Paste it into your MyBuilder job.";
    } catch {
      brief.focus();
      brief.select();
      status.textContent = "Automatic copy is unavailable. Copy the selected brief.";
    }
  });
}
