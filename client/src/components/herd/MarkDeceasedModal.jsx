import { useState } from "react";
import { FiAlertTriangle, FiSave, FiX } from "react-icons/fi";
import { markAnimalDeceased } from "../../services/herd.service";
import { getLocalDate, toInputDate } from "../../utils/animalCare";

export default function MarkDeceasedModal({
  animal,
  onClose,
  onAnimalUpdated,
}) {
  const isAlreadyDeceased = animal.status === "DECEASED";
  const [form, setForm] = useState({
    death_date: toInputDate(animal.death_date) || getLocalDate(),
    cause_of_death: animal.cause_of_death || "",
    death_notes: animal.death_notes || "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    const birthDate = toInputDate(animal.date_of_birth);
    if (!form.death_date) {
      setError("Please provide the date of death.");
      return;
    }
    if (form.death_date > getLocalDate()) {
      setError("Death date cannot be in the future.");
      return;
    }
    if (birthDate && form.death_date < birthDate) {
      setError("Death date cannot be earlier than the animal's date of birth.");
      return;
    }

    try {
      setLoading(true);
      const response = await markAnimalDeceased(animal.animal_id, {
        death_date: form.death_date,
        cause_of_death: form.cause_of_death.trim() || null,
        death_notes: form.death_notes.trim() || null,
      });
      onAnimalUpdated(response.animal);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the death record. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="herd-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div
        className="herd-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="deceased-modal-title"
        aria-busy={loading}
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">ANIMAL LIFECYCLE</span>
            <h2 id="deceased-modal-title">
              {isAlreadyDeceased ? "Edit Death Record" : "Mark as Deceased"}
            </h2>
            <p>
              {animal.name || "Unnamed animal"} · {animal.tag_number}
            </p>
          </div>
          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            disabled={loading}
            aria-label="Close deceased workflow"
          >
            <FiX />
          </button>
        </div>

        <div className="deceased-workflow-notice">
          <FiAlertTriangle />
          <p>
            The animal will be excluded from active operations and reminders.
            Its history, photos, offspring links, and financial records will be
            preserved.
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="herd-form-grid">
            <div className="herd-form-group">
              <label htmlFor="animal-death-date">Date of Death *</label>
              <input
                id="animal-death-date"
                name="death_date"
                type="date"
                value={form.death_date}
                onChange={handleChange}
                max={getLocalDate()}
                min={toInputDate(animal.date_of_birth) || undefined}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="animal-cause-of-death">Cause of Death</label>
              <input
                id="animal-cause-of-death"
                name="cause_of_death"
                type="text"
                value={form.cause_of_death}
                onChange={handleChange}
                maxLength={180}
                placeholder="e.g. Illness, accident, unknown"
              />
            </div>

            <div className="herd-form-group deceased-notes-field">
              <label htmlFor="animal-death-notes">Additional Notes</label>
              <textarea
                id="animal-death-notes"
                name="death_notes"
                value={form.death_notes}
                onChange={handleChange}
                maxLength={2000}
                rows={4}
                placeholder="Optional observations or veterinary context"
              />
            </div>
          </div>

          {error && (
            <div className="herd-form-error" role="alert">
              <FiAlertTriangle />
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
              className="herd-submit-button deceased-submit-button"
              disabled={loading}
            >
              <FiSave />
              {loading
                ? "Saving..."
                : isAlreadyDeceased
                  ? "Save Death Record"
                  : "Mark as Deceased"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
