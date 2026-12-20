
import { useState } from "react";
import {
  FiX,
  FiDroplet,
  FiAlertCircle,
} from "react-icons/fi";

import {
  createMilkRecord,
  updateMilkRecord,
} from "../../services/milk.service";

const getToday = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

export default function RecordMilkModal({
  onClose,
  onMilkSaved,
  animals = [],
  record = null,
}) {
  const isEditing = Boolean(record);

  const [form, setForm] = useState({
    animal_id: record?.animal_id?.toString() || "",
    record_date: record?.record_date
      ? String(record.record_date).slice(0, 10)
      : getToday(),
    session: record?.session || "",
    quantity_litres:
      record?.quantity_litres?.toString() || "",
    notes: record?.notes || "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const activeAnimals = animals.filter(
    (animal) =>
      animal.status === "ACTIVE" ||
      animal.animal_id === record?.animal_id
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

    const quantity = Number(form.quantity_litres);

    if (!form.animal_id) {
      setError("Please select an animal.");
      return;
    }

    if (!form.record_date) {
      setError("Please select the recording date.");
      return;
    }

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(form.quantity_litres)
    ) {
      setError(
        "Enter a valid milk quantity greater than zero, with up to two decimal places."
      );
      return;
    }

    try {
      setLoading(true);

      const payload = {
        animal_id: Number(form.animal_id),
        record_date: form.record_date,
        session: form.session || null,
        quantity_litres: quantity,
        notes: form.notes.trim() || null,
      };

      const result = isEditing
        ? await updateMilkRecord(
            record.milk_record_id,
            payload
          )
        : await createMilkRecord(payload);

      onMilkSaved(result.data);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the milk production record. Please try again."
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
        aria-labelledby="milk-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <span className="welcome-label">
              MILK PRODUCTION
            </span>

            <h2 id="milk-modal-title">
              {isEditing
                ? "Edit Milk Record"
                : "Record Milk Production"}
            </h2>

            <p>
              {isEditing
                ? "Update the milk production details."
                : "Record milk collected from an animal."}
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
              <label htmlFor="milk-animal">
                Animal *
              </label>

              <select
                id="milk-animal"
                name="animal_id"
                value={form.animal_id}
                onChange={handleChange}
                required
              >
                <option value="">Select animal</option>

                {activeAnimals.map((animal) => (
                  <option
                    key={animal.animal_id}
                    value={animal.animal_id}
                  >
                    {animal.tag_number}
                    {animal.name ? ` - ${animal.name}` : ""}
                  </option>
                ))}
              </select>

              {activeAnimals.length === 0 && (
                <small>
                  No active animals are available.
                </small>
              )}
            </div>

            <div className="herd-form-group">
              <label htmlFor="milk-date">
                Recording Date *
              </label>

              <input
                id="milk-date"
                name="record_date"
                type="date"
                value={form.record_date}
                onChange={handleChange}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="milk-session">
                Milking Session
              </label>

              <select
                id="milk-session"
                name="session"
                value={form.session}
                onChange={handleChange}
              >
                <option value="">Unspecified</option>
                <option value="MORNING">Morning</option>
                <option value="EVENING">Evening</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="milk-quantity">
                Quantity (Litres) *
              </label>

              <input
                id="milk-quantity"
                name="quantity_litres"
                type="number"
                min="0.01"
                max="99999999.99"
                step="0.01"
                value={form.quantity_litres}
                onChange={handleChange}
                placeholder="e.g. 12.50"
                required
              />
            </div>

            <div className="herd-form-group milk-notes-field">
              <label htmlFor="milk-notes">
                Notes
              </label>

              <textarea
                id="milk-notes"
                name="notes"
                value={form.notes}
                onChange={handleChange}
                placeholder="Additional production details..."
                rows={3}
                maxLength={1000}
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
              disabled={loading || activeAnimals.length === 0}
            >
              <FiDroplet />

              {loading
                ? "Saving..."
                : isEditing
                  ? "Update Record"
                  : "Save Milk Record"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
