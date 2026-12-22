export const CARE_MANAGER_ROLES = [
  "ADMINISTRATOR",
  "FARM_OWNER",
  "FARM_MANAGER",
  "VET_OFFICER",
];

export const CARE_DELETE_ROLES = ["ADMINISTRATOR", "FARM_OWNER"];

export function getLocalDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function toInputDate(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

export function formatDate(value, fallback = "Not recorded") {
  if (!value) return fallback;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return fallback;

  return date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatNumber(value, suffix = "") {
  const formatted = new Intl.NumberFormat("en-KE", {
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
  return `${formatted}${suffix}`;
}

export function formatMoney(value) {
  return new Intl.NumberFormat("en-KE", {
    style: "currency",
    currency: "KES",
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

export function getAnimalLabel(animal) {
  if (!animal) return "Unknown animal";
  const tag = animal.tag_number || animal.calf_tag_number;
  const name = animal.name || animal.animal_name || animal.calf_name;
  return [tag, name].filter(Boolean).join(" · ") || `Animal #${animal.animal_id}`;
}

export function getRecordAnimalLabel(record) {
  return getAnimalLabel({
    animal_id: record.animal_id,
    tag_number: record.tag_number,
    animal_name: record.animal_name,
  });
}

export function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

export function isPastDate(value) {
  return Boolean(value && toInputDate(value) < getLocalDate());
}

export function isDueSoon(value, days = 30) {
  if (!value) return false;
  const today = getLocalDate();
  const limit = new Date(`${today}T00:00:00`);
  limit.setDate(limit.getDate() + days);
  const due = toInputDate(value);
  return due >= today && due <= getLocalDateFromDate(limit);
}

function getLocalDateFromDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
