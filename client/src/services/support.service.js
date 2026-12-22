import api from "./api";

export async function sendSupportRequest(data) {
  const response = await api.post("/support", data);
  return response.data;
}