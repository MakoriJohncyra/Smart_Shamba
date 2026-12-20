
import { useState } from "react";
import {
  FiX,
  FiPackage,
  FiAlertCircle,
} from "react-icons/fi";

import {
  createFeedRecord,
  updateFeedRecord,
} from "../../services/feed.service";

const FEED_UNITS = [
  "kg",
  "g",
  "litres",
  "ml",
  "bags",
  "bales",
  "pieces",
  "sacks",
];

export default function RecordFeedModal({
  onClose,
  onFeedSaved,
  animals = [],
  farms = [],
  user,
  record = null,
}) {
  const isEditing = Boolean(record);
  const isAdmin = user?.role === "ADMINISTRATOR";

  const [form, setForm] = useState({
    farm_id: record?.farm_id?.toString() || user?.farm_id?.toString() || "",
    animal_id: record?.animal_id?.toString() || "",
    feed_type: record?.feed_type || "",
    quantity: record?.quantity?.toString() || "",
    unit: record?.unit || "kg",
    cost: record?.cost?.toString() || "",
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

    const quantity = Number(form.quantity);
    const cost = form.cost === "" ? null : Number(form.cost);

    if (isAdmin && !form.farm_id) {
      setError("Please select a farm.");
      return;
    }

    if (!form.feed_type.trim()) {
      setError("Please enter the feed type.");
      return;
    }

    if (
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      quantity > 99999999.99 ||
      !/^\d+(\.\d{1,2})?$/.test(form.quantity)
    ) {
      setError("Enter a valid quantity greater than zero, with up to two decimal places.");
      return;
    }

    if (!form.unit) {
      setError("Please select a measurement unit.");
      return;
    }

    if (
      cost !== null &&
      (!Number.isFinite(cost) ||
        cost < 0 ||
        cost > 9999999999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(form.cost))
    ) {
      setError("Enter a valid cost with up to two decimal places.");
      return;
    }

    try {
      setLoading(true);

      const payload = {
        animal_id: form.animal_id
          ? Number(form.animal_id)
          : null,
        feed_type: form.feed_type.trim(),
        quantity,
        unit: form.unit,
        cost,
      };

      if (isAdmin) {
        payload.farm_id = Number(form.farm_id);
      }

      const result = isEditing
        ? await updateFeedRecord(record.feed_record_id, payload)
        : await createFeedRecord(payload);

      onFeedSaved(result.data);
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to save the feed record. Please try again."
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
        aria-labelledby="feed-modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="herd-modal-header">
          <div>
            <span className="welcome-label">
              FEEDING MANAGEMENT
            </span>

            <h2 id="feed-modal-title">
              {isEditing ? "Edit Feed Record" : "Record Feed"}
            </h2>

            <p>
              {isEditing
                ? "Update the feeding details."
                : "Record feed supplied to an animal or the entire farm."}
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
            {isAdmin && (
              <div className="herd-form-group">
                <label htmlFor="feed-farm">
                  Farm *
                </label>

                <select
                  id="feed-farm"
                  name="farm_id"
                  value={form.farm_id}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select farm</option>

                  {farms.map((farm) => (
                    <option
                      key={farm.farm_id}
                      value={farm.farm_id}
                    >
                      {farm.farm_name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="herd-form-group">
              <label htmlFor="feed-animal">
                Animal
              </label>

              <select
                id="feed-animal"
                name="animal_id"
                value={form.animal_id}
                onChange={handleChange}
              >
                <option value="">Farm-wide feeding</option>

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

              <small>
                Leave unselected for feed supplied to the entire farm.
              </small>
            </div>

            <div className="herd-form-group">
              <label htmlFor="feed-type">
                Feed Type *
              </label>

              <input
                id="feed-type"
                name="feed_type"
                type="text"
                value={form.feed_type}
                onChange={handleChange}
                placeholder="e.g. Dairy meal, hay, silage"
                maxLength={120}
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="feed-quantity">
                Quantity *
              </label>

              <input
                id="feed-quantity"
                name="quantity"
                type="number"
                min="0.01"
                max="99999999.99"
                step="0.01"
                value={form.quantity}
                onChange={handleChange}
                placeholder="e.g. 25.50"
                required
              />
            </div>

            <div className="herd-form-group">
              <label htmlFor="feed-unit">
                Measurement Unit *
              </label>

              <select
                id="feed-unit"
                name="unit"
                value={form.unit}
                onChange={handleChange}
                required
              >
                {FEED_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div className="herd-form-group">
              <label htmlFor="feed-cost">
                Cost (KSh)
              </label>

              <input
                id="feed-cost"
                name="cost"
                type="number"
                min="0"
                max="9999999999.99"
                step="0.01"
                value={form.cost}
                onChange={handleChange}
                placeholder="e.g. 1500.00"
              />

              <small>
                Optional. Leave blank if the cost is unknown.
              </small>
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
              disabled={
                loading ||
                (isAdmin && farms.length === 0)
              }
            >
              <FiPackage />

              {loading
                ? "Saving..."
                : isEditing
                  ? "Update Record"
                  : "Save Feed Record"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
