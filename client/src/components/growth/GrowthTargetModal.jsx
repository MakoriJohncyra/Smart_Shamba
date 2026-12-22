import { useState } from "react";
import { FiAlertCircle, FiTarget, FiX } from "react-icons/fi";
import {
  createGrowthTarget,
  updateGrowthTarget,
} from "../../services/animal-care.service";
import { getErrorMessage, getLocalDate } from "../../utils/animalCare";

export default function GrowthTargetModal({ target, animals, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    animal_id: target?.animal_id ? String(target.animal_id) : "",
    target_weight_kg: target?.target_weight_kg || "",
    target_date: target?.target_date?.slice(0, 10) || "",
    notes: target?.notes || "",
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
      setError("Select the animal for this growth target.");
      return;
    }
    if (
      !Number.isFinite(Number(form.target_weight_kg)) ||
      Number(form.target_weight_kg) <= 0
    ) {
      setError("Target weight must be greater than zero.");
      return;
    }
    if (!form.target_date) {
      setError("Select the target date.");
      return;
    }

    const payload = {
      animal_id: Number(form.animal_id),
      target_weight_kg: Number(form.target_weight_kg),
      target_date: form.target_date,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    try {
      if (target) {
        await updateGrowthTarget(target.growth_target_id, payload);
      } else {
        await createGrowthTarget(payload);
      }
      onSaved(`Growth target ${target ? "updated" : "set"} successfully.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to save this growth target."));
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
        aria-labelledby="growth-target-title"
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">GROWTH TARGET</span>
            <h2 id="growth-target-title">{target ? "Edit growth target" : "Set growth target"}</h2>
            <p>
              {target
                ? `Update the target for ${target.tag_number}${target.animal_name ? ` · ${target.animal_name}` : ""}.`
                : "The animal’s latest recorded weight becomes the starting point."}
            </p>
          </div>
          <button type="button" className="herd-modal-close" onClick={onClose} disabled={saving} aria-label="Close growth target form"><FiX /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="care-form-grid">
            <label className="care-field care-field-wide">
              Animal *
              <select name="animal_id" value={form.animal_id} onChange={handleChange} disabled={Boolean(target)} required>
                <option value="">Select animal</option>
                {animals.map((animal) => (
                  <option key={animal.animal_id} value={animal.animal_id}>
                    {animal.tag_number}{animal.name ? ` · ${animal.name}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="care-field">
              Target weight (kg) *
              <input type="number" name="target_weight_kg" value={form.target_weight_kg} onChange={handleChange} min="0.01" step="0.01" placeholder="e.g. 250.00" required />
            </label>
            <label className="care-field">
              Target date *
              <input type="date" name="target_date" value={form.target_date} onChange={handleChange} min={target ? undefined : getLocalDate()} required />
            </label>
            <label className="care-field care-field-wide">
              Notes
              <textarea name="notes" value={form.notes} onChange={handleChange} rows={3} placeholder="Feeding or management objective" />
            </label>
          </div>

          {!target && <p className="decision-form-hint">A weight measurement must already exist for the selected animal. Each animal has one editable target.</p>}
          {error && <div className="herd-form-error" role="alert"><FiAlertCircle /><span>{error}</span></div>}

          <div className="herd-modal-actions">
            <button type="button" className="herd-cancel-button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="herd-submit-button" disabled={saving}>
              <FiTarget />{saving ? "Saving..." : target ? "Save changes" : "Set target"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
