import { useState } from "react";
import { FiAlertCircle, FiShield, FiX } from "react-icons/fi";
import {
  createHealthRecord,
  createVaccinationRecord,
  updateHealthRecord,
  updateVaccinationRecord,
} from "../../services/animal-care.service";
import {
  getErrorMessage,
  getLocalDate,
  getRecordAnimalLabel,
  toInputDate,
} from "../../utils/animalCare";

const healthInitial = {
  animal_id: "",
  visit_date: getLocalDate(),
  symptoms: "",
  diagnosis: "",
  treatment: "",
  follow_up_date: "",
  notes: "",
};

const vaccinationInitial = {
  animal_id: "",
  vaccine_name: "",
  vaccination_date: getLocalDate(),
  next_due_date: "",
  batch_number: "",
  notes: "",
};

function getInitialForm(type, record) {
  if (type === "vaccination") {
    return record
      ? {
          animal_id: String(record.animal_id),
          vaccine_name: record.vaccine_name || "",
          vaccination_date: toInputDate(record.vaccination_date),
          next_due_date: toInputDate(record.next_due_date),
          batch_number: record.batch_number || "",
          notes: record.notes || "",
        }
      : vaccinationInitial;
  }

  return record
    ? {
        animal_id: String(record.animal_id),
        visit_date: toInputDate(record.visit_date),
        symptoms: record.symptoms || "",
        diagnosis: record.diagnosis || "",
        treatment: record.treatment || "",
        follow_up_date: toInputDate(record.follow_up_date),
        notes: record.notes || "",
      }
    : healthInitial;
}

export default function HealthRecordModal({
  type,
  record,
  animals,
  onClose,
  onSaved,
}) {
  const isVaccination = type === "vaccination";
  const [form, setForm] = useState(() => getInitialForm(type, record));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const eventDate = isVaccination ? form.vaccination_date : form.visit_date;
  const title = isVaccination ? "vaccination" : "health visit";

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (!form.animal_id) {
      setError("Select the animal for this record.");
      return;
    }

    if (!eventDate) {
      setError(`Enter the ${isVaccination ? "vaccination" : "visit"} date.`);
      return;
    }

    if (
      !isVaccination &&
      !form.symptoms.trim() &&
      !form.diagnosis.trim() &&
      !form.treatment.trim()
    ) {
      setError("Enter at least the symptoms, diagnosis or treatment.");
      return;
    }

    if (isVaccination && !form.vaccine_name.trim()) {
      setError("Enter the vaccine name.");
      return;
    }

    const dueDate = isVaccination
      ? form.next_due_date
      : form.follow_up_date;

    if (dueDate && dueDate < eventDate) {
      setError(
        `${isVaccination ? "Next due date" : "Follow-up date"} cannot be earlier than the ${isVaccination ? "vaccination" : "visit"} date.`,
      );
      return;
    }

    setSaving(true);

    try {
      if (isVaccination) {
        const payload = {
          animal_id: Number(form.animal_id),
          vaccine_name: form.vaccine_name.trim(),
          vaccination_date: form.vaccination_date,
          next_due_date: form.next_due_date || null,
          batch_number: form.batch_number.trim() || null,
          notes: form.notes.trim() || null,
        };

        if (record) {
          await updateVaccinationRecord(record.vaccination_record_id, payload);
        } else {
          await createVaccinationRecord(payload);
        }
      } else {
        const payload = {
          animal_id: Number(form.animal_id),
          visit_date: form.visit_date,
          symptoms: form.symptoms.trim() || null,
          diagnosis: form.diagnosis.trim() || null,
          treatment: form.treatment.trim() || null,
          follow_up_date: form.follow_up_date || null,
          notes: form.notes.trim() || null,
        };

        if (record) {
          await updateHealthRecord(record.health_record_id, payload);
        } else {
          await createHealthRecord(payload);
        }
      }

      onSaved(
        `${isVaccination ? "Vaccination" : "Health visit"} ${record ? "updated" : "recorded"} successfully.`,
      );
    } catch (requestError) {
      setError(
        getErrorMessage(requestError, `Unable to save this ${title} record.`),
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
        aria-labelledby="care-record-title"
      >
        <div className="herd-modal-header">
          <div>
            <span className="care-eyebrow">ANIMAL CARE</span>
            <h2 id="care-record-title">
              {record ? "Edit" : "Record"} {title}
            </h2>
            <p>
              {record
                ? `Update the record for ${getRecordAnimalLabel(record)}.`
                : "Enter a clear clinical record for one animal."}
            </p>
          </div>
          <button
            type="button"
            className="herd-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close record form"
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

            {isVaccination ? (
              <>
                <label className="care-field">
                  Vaccine name *
                  <input
                    name="vaccine_name"
                    value={form.vaccine_name}
                    onChange={handleChange}
                    maxLength={150}
                    placeholder="e.g. FMD vaccine"
                    required
                  />
                </label>
                <label className="care-field">
                  Batch number
                  <input
                    name="batch_number"
                    value={form.batch_number}
                    onChange={handleChange}
                    maxLength={100}
                    placeholder="Optional batch reference"
                  />
                </label>
                <label className="care-field">
                  Vaccination date *
                  <input
                    type="date"
                    name="vaccination_date"
                    value={form.vaccination_date}
                    onChange={handleChange}
                    max={getLocalDate()}
                    required
                  />
                </label>
                <label className="care-field">
                  Next due date
                  <input
                    type="date"
                    name="next_due_date"
                    value={form.next_due_date}
                    onChange={handleChange}
                    min={form.vaccination_date || undefined}
                  />
                </label>
              </>
            ) : (
              <>
                <label className="care-field">
                  Visit date *
                  <input
                    type="date"
                    name="visit_date"
                    value={form.visit_date}
                    onChange={handleChange}
                    max={getLocalDate()}
                    required
                  />
                </label>
                <label className="care-field">
                  Follow-up date
                  <input
                    type="date"
                    name="follow_up_date"
                    value={form.follow_up_date}
                    onChange={handleChange}
                    min={form.visit_date || undefined}
                  />
                </label>
                <label className="care-field care-field-wide">
                  Symptoms
                  <textarea
                    name="symptoms"
                    value={form.symptoms}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Observed signs and symptoms"
                  />
                </label>
                <label className="care-field care-field-wide">
                  Diagnosis
                  <textarea
                    name="diagnosis"
                    value={form.diagnosis}
                    onChange={handleChange}
                    rows={2}
                    placeholder="Diagnosis or suspected condition"
                  />
                </label>
                <label className="care-field care-field-wide">
                  Treatment
                  <textarea
                    name="treatment"
                    value={form.treatment}
                    onChange={handleChange}
                    rows={3}
                    placeholder="Medicine, dosage and care provided"
                  />
                </label>
              </>
            )}

            <label className="care-field care-field-wide">
              Notes
              <textarea
                name="notes"
                value={form.notes}
                onChange={handleChange}
                rows={3}
                placeholder="Additional observations or instructions"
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
              <FiShield />
              {saving
                ? "Saving..."
                : `${record ? "Save changes" : `Record ${title}`}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
