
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
