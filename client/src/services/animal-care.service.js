import api from "./api";

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );

export async function getHealthRecords(params = {}) {
  const response = await api.get("/health", { params: cleanParams(params) });
  return response.data.health_records || [];
}

export async function createHealthRecord(data) {
  const response = await api.post("/health", data);
  return response.data.health_record;
}

export async function updateHealthRecord(id, data) {
  const response = await api.put(`/health/${id}`, data);
  return response.data.health_record;
}

export async function deleteHealthRecord(id) {
  await api.delete(`/health/${id}`);
}

export async function getVaccinationRecords(params = {}) {
  const response = await api.get("/vaccinations", {
    params: cleanParams(params),
  });
  return response.data.vaccination_records || [];
}

export async function createVaccinationRecord(data) {
  const response = await api.post("/vaccinations", data);
  return response.data.vaccination_record;
}

export async function updateVaccinationRecord(id, data) {
  const response = await api.put(`/vaccinations/${id}`, data);
  return response.data.vaccination_record;
}

export async function deleteVaccinationRecord(id) {
  await api.delete(`/vaccinations/${id}`);
}

export async function getGrowthRecords(params = {}) {
  const response = await api.get("/growth", { params: cleanParams(params) });
  return response.data.growth_records || [];
}

export async function createGrowthRecord(data) {
  const response = await api.post("/growth", data);
  return response.data.growth_record;
}

export async function updateGrowthRecord(id, data) {
  const response = await api.put(`/growth/${id}`, data);
  return response.data.growth_record;
}

export async function deleteGrowthRecord(id) {
  await api.delete(`/growth/${id}`);
}

export async function getGrowthTargets(params = {}) {
  const response = await api.get("/growth/targets", {
    params: cleanParams(params),
  });
  return response.data;
}

export async function createGrowthTarget(data) {
  const response = await api.post("/growth/targets", data);
  return response.data.target;
}

export async function updateGrowthTarget(id, data) {
  const response = await api.put(`/growth/targets/${id}`, data);
  return response.data.target;
}

export async function deleteGrowthTarget(id) {
  await api.delete(`/growth/targets/${id}`);
}
