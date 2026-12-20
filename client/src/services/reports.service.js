import api from "./api";

const REPORT_ENDPOINTS = {
  "farm-overview": "/reports/farm-overview",
  "animal-population": "/reports/animal-population",
  "milk-production": "/reports/milk-production",
  "feed-consumption": "/reports/feed-consumption",
  "health-vaccination": "/reports/health-vaccination",
};

const EXPORT_ENDPOINTS = {
  pdf: {
    "farm-overview": "/pdf/farm-overview",
    "animal-population": "/pdf/animal-population",
    "milk-production": "/pdf/milk-production",
    "feed-consumption": "/pdf/feed-consumption",
    "health-vaccination": "/pdf/health-vaccination",
  },
  excel: {
    "farm-overview": "/excel/farm-overview",
    "animal-population": "/excel/animal-population",
    "milk-production": "/excel/milk-production",
    "feed-consumption": "/excel/feed-consumption",
    "health-vaccination": "/excel/health-vaccination",
  },
};

function cleanFilters(filters) {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== ""),
  );
}

export async function getReport(reportType, filters = {}) {
  const endpoint = REPORT_ENDPOINTS[reportType];

  if (!endpoint) {
    throw new Error("Unknown report type.");
  }

  const response = await api.get(endpoint, {
    params: cleanFilters(filters),
  });

  return response.data;
}

export async function downloadReport(
  reportType,
  format,
  filters = {},
) {
  const endpoint = EXPORT_ENDPOINTS[format]?.[reportType];

  if (!endpoint) {
    throw new Error("Unknown report export format.");
  }

  const response = await api.get(endpoint, {
    params: cleanFilters(filters),
    responseType: "blob",
  });

  const blob = new Blob([response.data], {
    type: response.headers["content-type"],
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const extension = format === "pdf" ? "pdf" : "xlsx";
  const date = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `smart-shamba-${reportType}-${date}.${extension}`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}