
import { useState } from "react";
import {
  FiX,
  FiHeart,
  FiAlertCircle,
} from "react-icons/fi";

import {
  createBreedingEvent,
  updateBreedingEvent,
} from "../../services/breeding.service";

const EVENT_TYPES = [
  { value: "HEAT", label: "Heat Detection" },
  { value: "SERVICE", label: "Artificial Insemination / Natural Service" },
  { value: "PREGNANCY_CHECK", label: "Pregnancy Check" },
  { value: "CALVING", label: "Calving" },
  { value: "OTHER", label: "Other" },
];

const getToday = () => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDateInput = (value) => {
  if (!value) return "";

  return String(value).slice(0, 10);
};

export default function RecordBreedingModal({
  onClose,
  onBreedingSaved,
  animals = [],
  user,
  record = null,
}) {
  const isEditing = Boolean(record);

  const [form, setForm] = useState({
    animal_id: record?.animal_id?.toString() || "",
    event_type: record?.event_type || "HEAT",
    event_date: formatDateInput(record?.event_date) || getToday(),
    sire_reference: record?.sire_reference || "",
    expected_due_date: formatDateInput(record?.expected_due_date),
    outcome: record?.outcome || "",
    notes: record?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeFemaleAnimals = animals.filter(
    (animal) =>
      animal.sex === "FEMALE" &&
      (
        animal.status === "ACTIVE" ||
        String(animal.animal_id) === String(record?.animal_id)
      )
  );

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.animal_id) {
      setError("Please select a female animal.");
      return;
    }

    if (!form.event_date) {
      setError("Please select the event date.");
      return;
    }

    if (
      form.expected_due_date &&
      form.expected_due_date < form.event_date
    ) {
      setError("The expected due date cannot be before the event date.");
      return;
    }

    if (form.sire_reference.trim().length > 120) {
      setError("The sire reference cannot exceed 120 characters.");
      return;
    }

    try {
      setLoading(true);

      const payload = {
        animal_id: Number(form.animal_id),
        event_type: form.event_type,
        event_date: form.event_date,
        sire_reference: form.sire_reference.trim() || null,
        expected_due_date: form.expected_due_date || null,
        outcome: form.outcome.trim() || null,
        notes: form.notes.trim() || null,
      };

      const result = isEditing
        ? await updateBreedingEvent(
            record.breeding_event_id,
            payload
          )
        : await createBreedingEvent(payload);

      onBreedingSaved(result);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the breeding event. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="herd-modal-overlay"
      onMouseDown={onClose}
    >
      <div
        className="herd-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="breeding-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <span className="welcome-label">
              BREEDING MANAGEMENT
            </span>

            <h2 id="breeding-modal-title">
              {isEditing ? "Edit Breeding Event" : "Record Breeding Event"}
            </h2>

            <p>
              {isEditing
                ? "Update the breeding event details."
                : "Record heat, service, pregnancy checks or calving."}
            </p>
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
            <div className="herd-form-group">
              <label htmlFor="breeding-animal">
                Female Animal *
              </label>

              <select
                id="breeding-animal"
                name="animal_id"
                value={form.animal_id}
                onChange={handleChange}
                required
              >
                <option value="">Select female animal</option>

                {activeFemaleAnimals.map((animal) => (
                  <option
                    key={animal.animal_id}
                    value={animal.animal_id}
                  >
                    {animal.tag_number}
                    {animal.name ? ` - ${animal.name}` : ""}
                  </option>
                ))}
              </select>

              <small>
                Only active female animals are available.
              </small>
            </div>

            <div className="herd-form-group">
              <label htmlFor="breeding-event-type">
                Event Type *
              </label>

              <select
                id="breeding-event-type"
                name="event_type"
                value={form.event_type}
                onChange={handleChange}
                required
              >
                {EVENT_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="breeding-event-date">
                Event Date *
              </label>

              <input
                id="breeding-event-date"
                name="event_date"
                type="date"
                value={form.event_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="breeding-sire">
                Sire Reference
              </label>

              <input
                id="breeding-sire"
                name="sire_reference"
                type="text"
                value={form.sire_reference}
                onChange={handleChange}
                maxLength={120}
                placeholder="Bull ID or semen reference"
              />

              <small>
                Useful for artificial insemination or natural service.
              </small>
            </div>

            <div className="herd-form-group">
              <label htmlFor="breeding-due-date">
                Expected Due Date
              </label>

              <input
                id="breeding-due-date"
                name="expected_due_date"
                type="date"
                min={form.event_date}
                value={form.expected_due_date}
                onChange={handleChange}
              />

              <small>
                Optional. Usually entered after a successful service or pregnancy check.
              </small>
            </div>

            <div className="herd-form-group">
              <label htmlFor="breeding-outcome">
                Outcome / Result
              </label>

              <input
                id="breeding-outcome"
                name="outcome"
                type="text"
                value={form.outcome}
                onChange={handleChange}
                placeholder="e.g. Pregnant, Not pregnant, Successful"
              />
            </div>

            <div className="herd-form-group herd-form-full">
              <label htmlFor="breeding-notes">
                Additional Notes
              </label>

              <textarea
                id="breeding-notes"
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows={4}
                placeholder="Enter any additional breeding information..."
              />
            </div>
          </div>

          {error && (
            <div className="herd-form-error">
              <FiAlertCircle />
              <span>{error}</span>
            </div>
          )}

          {activeFemaleAnimals.length === 0 && (
            <div className="herd-form-error">
              <FiAlertCircle />
              <span>
                No active female animals are available. Register an active female animal first.
              </span>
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
              disabled={loading || activeFemaleAnimals.length === 0}
            >
              <FiHeart />

              {loading
                ? "Saving..."
                : isEditing
                  ? "Update Event"
                  : "Save Breeding Event"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
