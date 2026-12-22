import { useState } from "react";
import { FiAlertCircle, FiTrendingUp, FiX } from "react-icons/fi";
import {
  createGrowthRecord,
  updateGrowthRecord,
} from "../../services/animal-care.service";
import {
  getErrorMessage,
  getLocalDate,
  getRecordAnimalLabel,
  toInputDate,
} from "../../utils/animalCare";

export default function GrowthRecordModal({
  record,
  animals,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(() => ({
    animal_id: record ? String(record.animal_id) : "",
    measured_on: record ? toInputDate(record.measured_on) : getLocalDate(),
    weight_kg: record?.weight_kg ?? "",
    height_cm: record?.height_cm ?? "",
    notes: record?.notes || "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.animal_id) {
      setError("Select the animal that was measured.");
      return;
    }

    if (!form.measured_on) {
      setError("Enter the measurement date.");
      return;
    }

    if (form.weight_kg === "" && form.height_cm === "") {
      setError("Enter at least a weight or a height measurement.");
      return;
    }

    for (const field of ["weight_kg", "height_cm"]) {
      if (
        form[field] !== "" &&
        (!Number.isFinite(Number(form[field])) || Number(form[field]) <= 0)
      ) {
        setError("Weight and height must be positive numbers when provided.");
        return;
      }
    }

    setSaving(true);

    try {
      const payload = {
        animal_id: Number(form.animal_id),
        measured_on: form.measured_on,
        weight_kg: form.weight_kg === "" ? null : Number(form.weight_kg),
        height_cm: form.height_cm === "" ? null : Number(form.height_cm),
        notes: form.notes.trim() || null,
      };

      if (record) {
        await updateGrowthRecord(record.growth_record_id, payload);
      } else {
        await createGrowthRecord(payload);
      }

      onSaved(`Growth measurement ${record ? "updated" : "recorded"} successfully.`);
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, "Unable to save the growth measurement."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="herd-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div
        className="herd-modal care-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="growth-record-title"
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">GROWTH MONITORING</span>
            <h2 id="growth-record-title">
              {record ? "Edit measurement" : "Record measurement"}
            </h2>
            <p>
              {record
                ? `Update the measurement for ${getRecordAnimalLabel(record)}.`
                : "Record weight, height or both for one animal."}
            </p>
          </div>
          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close measurement form"
          >
            <FiX />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="care-form-grid">
            <label className="care-field care-field-wide">
              Animal *
              <select
                name="animal_id"
                value={form.animal_id}
                onChange={handleChange}
                required
                disabled={Boolean(record)}
              >
                <option value="">Select animal</option>
                {animals.map((animal) => (
                  <option key={animal.animal_id} value={animal.animal_id}>
                    {animal.tag_number}
                    {animal.name ? ` · ${animal.name}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="care-field care-field-wide">
              Measurement date *
              <input
                type="date"
                name="measured_on"
                value={form.measured_on}
                onChange={handleChange}
                max={getLocalDate()}
                required
              />
            </label>

            <label className="care-field">
              Weight (kg)
              <input
                type="number"
                name="weight_kg"
                value={form.weight_kg}
                onChange={handleChange}
                min="0.01"
                step="0.01"
                placeholder="e.g. 185.50"
              />
            </label>

            <label className="care-field">
              Height (cm)
              <input
                type="number"
                name="height_cm"
                value={form.height_cm}
                onChange={handleChange}
                min="0.01"
                step="0.01"
                placeholder="e.g. 128.00"
              />
            </label>

            <label className="care-field care-field-wide">
              Notes
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows={3}
                placeholder="Body condition, feeding changes or other observations"
              />
            </label>
          </div>

          {error && (
            <div className="herd-form-error" role="alert">
              <FiAlertCircle />
              <span>{error}</span>
            </div>
          )}

          <div className="herd-modal-actions">
            <button
              type="button"
              className="herd-cancel-button"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="herd-submit-button"
              disabled={saving}
            >
              <FiTrendingUp />
              {saving
                ? "Saving..."
                : record
                  ? "Save changes"
                  : "Record measurement"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
