
import api from "./api";

// Fetch all animals belonging to the authenticated user's farm.
export const getAnimals = async () => {
  const response = await api.get("/animals");
  return response.data.animals || [];
};

// Fetch one animal by its ID.
export const getAnimalById = async (animalId) => {
  const response = await api.get(`/animals/${animalId}`);
  return response.data.animal;
};

// Fetch the animal profile and every linked operational record.
export const getAnimalHistory = async (animalId) => {
  const response = await api.get(`/animals/${animalId}/history`);
  return response.data;
};

// Register a new animal.
export const createAnimal = async (animalData) => {
  const response = await api.post("/animals", animalData);
  return response.data;
};

// Update an existing animal.
export const updateAnimal = async (animalId, animalData) => {
  const response = await api.put(`/animals/${animalId}`, animalData);
  return response.data;
};

// Record or correct an animal's death without deleting its history.
export const markAnimalDeceased = async (animalId, deathData) => {
  const response = await api.patch(
    `/animals/${animalId}/deceased`,
    deathData,
  );
  return response.data;
};

// Upload or replace an animal photo through the authenticated backend.
export const uploadAnimalImage = async (animalId, file) => {
  const formData = new FormData();
  formData.append("image", file);

  const response = await api.post(`/animal-images/${animalId}/image`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 60000,
  });
  return {
    ...response.data.data,
    animal_id: Number(animalId),
  };
};

export const deleteAnimalImage = async (animalId) => {
  const response = await api.delete(`/animal-images/${animalId}/image`);
  return response.data;
};
