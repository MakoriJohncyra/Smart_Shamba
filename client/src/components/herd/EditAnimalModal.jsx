
import { useEffect, useState } from "react";
import { FiX, FiAlertCircle, FiSave } from "react-icons/fi";
import {
  deleteAnimalImage,
  updateAnimal,
  uploadAnimalImage,
} from "../../services/herd.service";
import AnimalPhotoField from "./AnimalPhotoField";

const initialForm = {
  tag_number: "",
  name: "",
  species: "",
  breed: "",
  sex: "UNKNOWN",
  date_of_birth: "",
  status: "ACTIVE",
};

export default function EditAnimalModal({
  animal,
  onClose,
  onAnimalUpdated,
}) {
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState({ file: null, remove: false });

  useEffect(() => {
    if (animal) {
      setFormData({
        tag_number: animal.tag_number || "",
        name: animal.name || "",
        species: animal.species || "",
        breed: animal.breed || "",
        sex: animal.sex || "UNKNOWN",
        date_of_birth: animal.date_of_birth
          ? String(animal.date_of_birth).slice(0, 10)
          : "",
        status: animal.status || "ACTIVE",
      });
      setPhoto({ file: null, remove: false });
      setError("");
    }
  }, [animal]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    let savedAnimal = null;

    try {
      setLoading(true);
      setError("");

      const payload = {
        tag_number: formData.tag_number.trim(),
        name: formData.name.trim() || null,
        species: formData.species.trim(),
        breed: formData.breed.trim() || null,
        sex: formData.sex,
        date_of_birth: formData.date_of_birth || null,
        // An unchanged deceased status is managed only by the death-record endpoint.
        ...(animal.status === "DECEASED" && formData.status === "DECEASED"
          ? {}
          : { status: formData.status }),
      };

      const response = await updateAnimal(animal.animal_id, payload);
      savedAnimal = response.animal;
      onAnimalUpdated(savedAnimal);

      if (photo.file) {
        const image = await uploadAnimalImage(animal.animal_id, photo.file);
        savedAnimal = { ...savedAnimal, ...image };
        onAnimalUpdated(savedAnimal);
      } else if (photo.remove && animal.image_public_id) {
        await deleteAnimalImage(animal.animal_id);
        savedAnimal = { ...savedAnimal, image_url: null, image_public_id: null };
        onAnimalUpdated(savedAnimal);
      }

      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (savedAnimal
            ? "The animal details were saved, but the photo change failed. Save again to retry the photo change."
            : "Unable to update animal. Please try again."),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="herd-modal-overlay" onClick={onClose}>
      <div
        className="herd-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-animal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <h2 id="edit-animal-title">Edit Animal</h2>
            <p>Update the registered livestock information.</p>
          </div>

          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Close edit animal modal"
          >
            <FiX />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="herd-form-grid">
            <AnimalPhotoField
              id="edit-animal-photo"
              currentImageUrl={animal.image_url || ""}
              disabled={loading}
              onChange={setPhoto}
            />

            <div className="herd-form-group">
              <label htmlFor="edit-tag-number">Tag Number *</label>
              <input
                id="edit-tag-number"
                type="text"
                name="tag_number"
                value={formData.tag_number}
                onChange={handleChange}
                maxLength={60}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-animal-name">Animal Name</label>
              <input
                id="edit-animal-name"
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="Enter animal name"
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-species">Species *</label>
              <input
                id="edit-species"
                type="text"
                name="species"
                value={formData.species}
                onChange={handleChange}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-breed">Breed</label>
              <input
                id="edit-breed"
                type="text"
                name="breed"
                value={formData.breed}
                onChange={handleChange}
                placeholder="Enter breed"
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-sex">Sex *</label>
              <select
                id="edit-sex"
                name="sex"
                value={formData.sex}
                onChange={handleChange}
                required
              >
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="UNKNOWN">Unknown</option>
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-date-of-birth">Date of Birth</label>
              <input
                id="edit-date-of-birth"
                type="date"
                name="date_of_birth"
                value={formData.date_of_birth}
                onChange={handleChange}
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="edit-status">Status *</label>
              <select
                id="edit-status"
                name="status"
                value={formData.status}
                onChange={handleChange}
                required
              >
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                {animal.status === "DECEASED" && (
                  <option value="DECEASED">Deceased</option>
                )}
              </select>
              {animal.status === "DECEASED" && formData.status === "DECEASED" && (
                <small className="herd-field-help">
                  Use Death Record to correct the death details. Choose Active or
                  Inactive to reactivate the animal and clear those details.
                </small>
              )}
            </div>
          </div>

          {error && (
            <div className="herd-form-error">
              <FiAlertCircle />
              {error}
            </div>
          )}

          <div className="herd-modal-actions">
            <button
              type="button"
              className="herd-cancel-button"
              onClick={onClose}
              disabled={loading}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="herd-submit-button"
              disabled={loading}
            >
              <FiSave />
              {loading ? "Saving Changes..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
