import { useState } from "react";
import { FiX, FiPlus, FiAlertCircle } from "react-icons/fi";
import {
  createAnimal,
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
};

export default function AddAnimalModal({ onClose, onAnimalAdded }) {
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState({ file: null, remove: false });
  const [registeredAnimal, setRegisteredAnimal] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.tag_number.trim() || !form.species.trim()) {
      setError("Tag number and species are required.");
      return;
    }

    let savedAnimal = registeredAnimal;

    try {
      setLoading(true);

      if (!savedAnimal) {
        const payload = {
          tag_number: form.tag_number.trim(),
          name: form.name.trim() || null,
          species: form.species.trim(),
          breed: form.breed.trim() || null,
          sex: form.sex,
          date_of_birth: form.date_of_birth || null,
        };

        const result = await createAnimal(payload);
        savedAnimal = result.animal;
        setRegisteredAnimal(savedAnimal);
        onAnimalAdded(savedAnimal);
      }

      if (photo.file) {
        const image = await uploadAnimalImage(savedAnimal.animal_id, photo.file);
        savedAnimal = { ...savedAnimal, ...image };
        onAnimalAdded(savedAnimal);
      }

      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          (savedAnimal
            ? "The animal was registered, but its photo could not be uploaded. Retry the photo upload or cancel and edit the animal later."
            : "Unable to register this animal. Please try again."),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="herd-modal-overlay" onMouseDown={onClose}>
      <div
        className="herd-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-animal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <span className="welcome-label">LIVESTOCK MANAGEMENT</span>
            <h2 id="add-animal-title">Register New Animal</h2>
            <p>Add a new animal to your farm records.</p>
          </div>

          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            aria-label="Close form"
          >
            <FiX />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="herd-form-grid">
            <AnimalPhotoField
              id="add-animal-photo"
              disabled={loading}
              onChange={setPhoto}
            />

            <div className="herd-form-group">
              <label htmlFor="tag_number">Tag Number *</label>
              <input
                id="tag_number"
                name="tag_number"
                value={form.tag_number}
                onChange={handleChange}
                placeholder="e.g. COW-001"
                maxLength={60}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="name">Animal Name</label>
              <input
                id="name"
                name="name"
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Daisy"
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="species">Species *</label>
              <select
                id="species"
                name="species"
                value={form.species}
                onChange={handleChange}
                required
              >
                <option value="">Select species</option>
                <option value="CATTLE">Cattle</option>
                <option value="GOAT">Goat</option>
                <option value="SHEEP">Sheep</option>
                <option value="PIG">Pig</option>
                <option value="POULTRY">Poultry</option>
                <option value="RABBIT">Rabbit</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="breed">Breed</label>
              <input
                id="breed"
                name="breed"
                value={form.breed}
                onChange={handleChange}
                placeholder="e.g. Friesian"
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="sex">Sex</label>
              <select
                id="sex"
                name="sex"
                value={form.sex}
                onChange={handleChange}
              >
                <option value="UNKNOWN">Unknown</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="date_of_birth">Date of Birth</label>
              <input
                id="date_of_birth"
                name="date_of_birth"
                type="date"
                value={form.date_of_birth}
                onChange={handleChange}
                max={new Date().toISOString().split("T")[0]}
              />
            </div>
          </div>

          {error && (
            <div className="herd-form-error">
              <FiAlertCircle />
              <span>{error}</span>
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
              <FiPlus />
              {loading
                ? "Saving..."
                : registeredAnimal
                  ? "Retry Photo Upload"
                  : "Register Animal"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
//Added comment in herd

