import { useState } from "react";
import { FiAlertCircle, FiClock, FiX } from "react-icons/fi";
import {
  createFeedingSchedule,
  updateFeedingSchedule,
} from "../../services/feed.service";
import { getErrorMessage, getLocalDate } from "../../utils/animalCare";

const DAYS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

export default function FeedingScheduleModal({
  schedule,
  animals,
  farms,
  user,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(() => ({
    farm_id: schedule?.farm_id ? String(schedule.farm_id) : "",
    animal_id: schedule?.animal_id ? String(schedule.animal_id) : "",
    feed_type: schedule?.feed_type || "",
    quantity: schedule?.quantity || "",
    unit: schedule?.unit || "kg",
    frequency: schedule?.frequency || "DAILY",
    day_of_week:
      schedule?.day_of_week === null || schedule?.day_of_week === undefined
        ? "1"
        : String(schedule.day_of_week),
    feeding_time: schedule?.feeding_time?.slice(0, 5) || "06:30",
    start_date: schedule?.start_date?.slice(0, 10) || getLocalDate(),
    end_date: schedule?.end_date?.slice(0, 10) || "",
    is_active: schedule?.is_active ?? true,
    notes: schedule?.notes || "",
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = user?.role === "ADMINISTRATOR";
  const availableAnimals =
    isAdmin && form.farm_id
      ? animals.filter((animal) => String(animal.farm_id) === form.farm_id)
      : animals;

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
      ...(name === "farm_id" && value !== current.farm_id
        ? { animal_id: "" }
        : {}),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (isAdmin && !schedule && !form.farm_id) {
      setError("Select the farm for this schedule.");
      return;
    }
    if (!form.feed_type.trim() || !form.quantity || !form.unit.trim()) {
      setError("Enter the feed type, quantity and unit.");
      return;
    }
    if (!Number.isFinite(Number(form.quantity)) || Number(form.quantity) <= 0) {
      setError("Quantity must be greater than zero.");
      return;
    }
    if (form.end_date && form.end_date < form.start_date) {
      setError("End date cannot be earlier than start date.");
      return;
    }

    const payload = {
      farm_id: form.farm_id ? Number(form.farm_id) : null,
      animal_id: form.animal_id ? Number(form.animal_id) : null,
      feed_type: form.feed_type.trim(),
      quantity: Number(form.quantity),
      unit: form.unit.trim(),
      frequency: form.frequency,
      day_of_week:
        form.frequency === "WEEKLY" ? Number(form.day_of_week) : null,
      feeding_time: form.feeding_time,
      start_date: form.start_date,
      end_date: form.end_date || null,
      is_active: form.is_active,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    try {
      if (schedule) {
        await updateFeedingSchedule(schedule.schedule_id, payload);
      } else {
        await createFeedingSchedule(payload);
      }
      onSaved(`Feeding schedule ${schedule ? "updated" : "created"} successfully.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "Unable to save this feeding schedule."));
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
        aria-labelledby="feeding-schedule-title"
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">FEEDING PLAN</span>
            <h2 id="feeding-schedule-title">
              {schedule ? "Edit feeding schedule" : "Create feeding schedule"}
            </h2>
            <p>Set a recurring daily or weekly feeding instruction.</p>
          </div>
          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close feeding schedule form"
          >
            <FiX />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="care-form-grid">
            {isAdmin && !schedule && (
              <label className="care-field care-field-wide">
                Farm *
                <select name="farm_id" value={form.farm_id} onChange={handleChange} required>
                  <option value="">Select farm</option>
                  {farms.map((farm) => (
                    <option key={farm.farm_id} value={farm.farm_id}>{farm.farm_name}</option>
                  ))}
                </select>
              </label>
            )}

            <label className="care-field care-field-wide">
              Animal allocation
              <select
                name="animal_id"
                value={form.animal_id}
                onChange={handleChange}
                disabled={Boolean(schedule)}
              >
                <option value="">Farm-wide schedule</option>
                {availableAnimals.map((animal) => (
                  <option key={animal.animal_id} value={animal.animal_id}>
                    {animal.tag_number}{animal.name ? ` · ${animal.name}` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="care-field care-field-wide">
              Feed type *
              <input
                name="feed_type"
                value={form.feed_type}
                onChange={handleChange}
                maxLength={120}
                placeholder="e.g. Dairy meal"
                required
              />
            </label>

            <label className="care-field">
              Quantity per feeding *
              <input
                type="number"
                name="quantity"
                value={form.quantity}
                onChange={handleChange}
                min="0.01"
                step="0.01"
                required
              />
            </label>
            <label className="care-field">
              Unit *
              <input name="unit" value={form.unit} onChange={handleChange} maxLength={30} required />
            </label>

            <label className="care-field">
              Frequency *
              <select name="frequency" value={form.frequency} onChange={handleChange}>
                <option value="DAILY">Daily</option>
                <option value="WEEKLY">Weekly</option>
              </select>
            </label>
            {form.frequency === "WEEKLY" && (
              <label className="care-field">
                Day of week *
                <select name="day_of_week" value={form.day_of_week} onChange={handleChange}>
                  {DAYS.map((day) => <option key={day.value} value={day.value}>{day.label}</option>)}
                </select>
              </label>
            )}
            <label className="care-field">
              Feeding time *
              <input type="time" name="feeding_time" value={form.feeding_time} onChange={handleChange} required />
            </label>

            <label className="care-field">
              Start date *
              <input type="date" name="start_date" value={form.start_date} onChange={handleChange} required />
            </label>
            <label className="care-field">
              End date
              <input type="date" name="end_date" value={form.end_date} onChange={handleChange} min={form.start_date} />
            </label>

            <label className="care-field care-field-wide">
              Notes
              <textarea name="notes" value={form.notes} onChange={handleChange} rows={3} placeholder="Preparation or feeding instructions" />
            </label>

            <label className="decision-checkbox care-field-wide">
              <input type="checkbox" name="is_active" checked={form.is_active} onChange={handleChange} />
              <span><strong>Active schedule</strong><small>Include this schedule in the farm’s feeding plan.</small></span>
            </label>
          </div>

          {error && <div className="herd-form-error" role="alert"><FiAlertCircle /><span>{error}</span></div>}

          <div className="herd-modal-actions">
            <button type="button" className="herd-cancel-button" onClick={onClose} disabled={saving}>Cancel</button>
            <button type="submit" className="herd-submit-button" disabled={saving}>
              <FiClock />{saving ? "Saving..." : schedule ? "Save changes" : "Create schedule"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
