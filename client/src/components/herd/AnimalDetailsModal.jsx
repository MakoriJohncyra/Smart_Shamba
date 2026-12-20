import { useEffect, useState } from "react";
import { FiX, FiAlertCircle, FiRefreshCw } from "react-icons/fi";
import { getAnimalById } from "../../services/herd.service";

function formatDate(value) {
  if (!value) return "Not provided";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Not provided";

  return date.toLocaleDateString("en-KE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function DetailItem({ label, value }) {
  return (
    <div className="animal-detail-item">
      <span>{label}</span>
      <strong>{value ?? "Not provided"}</strong>
    </div>
  );
}

export default function AnimalDetailsModal({ animalId, onClose }) {
  const [animal, setAnimal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnimal = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getAnimalById(animalId);
      setAnimal(data);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load animal details. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnimal();
  }, [animalId]);

  return (
    <div
      className="herd-modal-overlay"
      onClick={onClose}
    >
      <div
        className="herd-modal animal-details-modal"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <h2>Animal Details</h2>
            <p>View the animal's registered information.</p>
          </div>

          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            aria-label="Close animal details"
          >
            <FiX />
          </button>
        </div>

        {loading ? (
          <div className="animal-details-state">
            <FiRefreshCw className="animal-details-spinner" />
            <p>Loading animal details...</p>
          </div>
        ) : error ? (
          <div className="animal-details-state animal-details-error">
            <FiAlertCircle size={24} />
            <p>{error}</p>

            <button
              type="button"
              className="herd-submit-button"
              onClick={loadAnimal}
            >
              Try Again
            </button>
          </div>
        ) : animal ? (
          <>
            <div className="animal-details-profile">
              <div className="animal-details-avatar">
                {animal.name
                  ? animal.name.charAt(0).toUpperCase()
                  : "A"}
              </div>

              <div>
                <h3>{animal.name || "Unnamed Animal"}</h3>
                <p>Tag: {animal.tag_number}</p>
                <span
                  className={`animal-details-status ${
                    animal.status === "ACTIVE" ? "active" : "inactive"
                  }`}
                >
                  {animal.status || "UNKNOWN"}
                </span>
              </div>
            </div>

            <div className="animal-details-section">
              <h3>Identification Information</h3>

              <div className="animal-details-grid">
                <DetailItem
                  label="Tag Number"
                  value={animal.tag_number}
                />
                <DetailItem
                  label="Animal Name"
                  value={animal.name}
                />
                <DetailItem
                  label="Species"
                  value={animal.species}
                />
                <DetailItem
                  label="Breed"
                  value={animal.breed}
                />
                <DetailItem
                  label="Sex"
                  value={animal.sex}
                />
                <DetailItem
                  label="Date of Birth"
                  value={formatDate(animal.date_of_birth)}
                />
              </div>
            </div>

            <div className="animal-details-section">
              <h3>Additional Information</h3>

              <div className="animal-details-grid">
                <DetailItem
                  label="Farm ID"
                  value={animal.farm_id}
                />
                <DetailItem
                  label="Registration Date"
                  value={formatDate(animal.created_at)}
                />
              </div>
            </div>
          </>
        ) : null}

        <div className="herd-modal-actions">
          <button
            type="button"
            className="herd-cancel-button"
            onClick={onClose}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}