
import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

// Validate YYYY-MM-DD dates
function isValidDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T00:00:00Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

// GET all breeding events
export async function getBreedingEvents(req, res, next) {
  try {
    const { animal_id, event_type, start_date, end_date } = req.query;

    const conditions = [];
    const values = [];

    let query = `
      SELECT
        be.breeding_event_id,
        be.animal_id,
        a.tag_number,
        a.name AS animal_name,
        be.event_type,
        be.event_date,
        be.sire_reference,
        be.expected_due_date,
        be.outcome,
        be.notes,
        be.recorded_by,
        u.full_name AS recorded_by_name,
        f.farm_id,
        f.farm_name
      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      JOIN farm f ON a.farm_id = f.farm_id
      LEFT JOIN "user" u ON be.recorded_by = u.user_id
    `;

    // Restrict non-administrators to their assigned farm
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      values.push(req.user.farm_id);
      conditions.push(`a.farm_id = $${values.length}`);
    }

    if (animal_id !== undefined) {
      if (!/^\d+$/.test(animal_id) || Number(animal_id) <= 0) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      values.push(animal_id);
      conditions.push(`be.animal_id = $${values.length}`);
    }

    if (event_type !== undefined) {
      const validTypes = [
        "HEAT",
        "SERVICE",
        "PREGNANCY_CHECK",
        "CALVING",
        "OTHER",
      ];

      const normalizedType = event_type.toUpperCase();

      if (!validTypes.includes(normalizedType)) {
        return res.status(400).json({
          message: "Invalid breeding event type.",
        });
      }

      values.push(normalizedType);
      conditions.push(`be.event_type = $${values.length}`);
    }

    if (start_date !== undefined) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date. Use YYYY-MM-DD.",
        });
      }

      values.push(start_date);
      conditions.push(`be.event_date >= $${values.length}::date`);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date. Use YYYY-MM-DD.",
        });
      }

      values.push(end_date);
      conditions.push(`be.event_date <= $${values.length}::date`);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }

    query += " ORDER BY be.event_date DESC, be.breeding_event_id DESC";

    const result = await pool.query(query, values);

    return res.status(200).json({
      count: result.rows.length,
      breeding_events: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// GET a single breeding event by ID
export async function getBreedingEventById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid breeding event ID.",
      });
    }

    const values = [id];

    let query = `
      SELECT
        be.breeding_event_id,
        be.animal_id,
        a.tag_number,
        a.name AS animal_name,
        be.event_type,
        be.event_date,
        be.sire_reference,
        be.expected_due_date,
        be.outcome,
        be.notes,
        be.recorded_by,
        u.full_name AS recorded_by_name,
        f.farm_id,
        f.farm_name
      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      JOIN farm f ON a.farm_id = f.farm_id
      LEFT JOIN "user" u ON be.recorded_by = u.user_id
      WHERE be.breeding_event_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      values.push(req.user.farm_id);
      query += ` AND a.farm_id = $${values.length}`;
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Breeding event not found.",
      });
    }

    return res.status(200).json({
      breeding_event: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// CREATE a breeding event
export async function createBreedingEvent(req, res, next) {
  try {
    const {
      animal_id,
      event_type,
      event_date,
      sire_reference,
      expected_due_date,
      outcome,
      notes,
    } = req.body;

    const validTypes = [
      "HEAT",
      "SERVICE",
      "PREGNANCY_CHECK",
      "CALVING",
      "OTHER",
    ];

    if (
      !animal_id ||
      !/^\d+$/.test(String(animal_id)) ||
      Number(animal_id) <= 0
    ) {
      return res.status(400).json({
        message: "A valid animal ID is required.",
      });
    }

    if (!event_type || !validTypes.includes(String(event_type).toUpperCase())) {
      return res.status(400).json({
        message: "A valid event type is required.",
        valid_types: validTypes,
      });
    }

    if (!isValidDate(event_date)) {
      return res.status(400).json({
        message: "A valid event date in YYYY-MM-DD format is required.",
      });
    }

    if (expected_due_date && !isValidDate(expected_due_date)) {
      return res.status(400).json({
        message: "Expected due date must use YYYY-MM-DD format.",
      });
    }

    if (expected_due_date && expected_due_date < event_date) {
      return res.status(400).json({
        message: "Expected due date cannot be earlier than the event date.",
      });
    }

    if (
      sire_reference !== undefined &&
      sire_reference !== null &&
      (typeof sire_reference !== "string" || sire_reference.length > 120)
    ) {
      return res.status(400).json({
        message: "Sire reference must not exceed 120 characters.",
      });
    }

    if (
      outcome !== undefined &&
      outcome !== null &&
      typeof outcome !== "string"
    ) {
      return res.status(400).json({
        message: "Outcome must be text.",
      });
    }

    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const normalizedType = String(event_type).toUpperCase();

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, tag_number, name, status
       FROM animal
       WHERE animal_id = $1`,
      [animal_id],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(animal.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message:
          "You cannot record breeding events for animals outside your farm.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Cannot record a breeding event for an inactive animal.",
      });
    }

    const result = await pool.query(
      `INSERT INTO breeding_event (
        animal_id,
        event_type,
        event_date,
        sire_reference,
        expected_due_date,
        outcome,
        recorded_by,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        animal_id,
        normalizedType,
        event_date,
        sire_reference?.trim() || null,
        expected_due_date || null,
        outcome?.trim() || null,
        req.user.user_id,
        notes?.trim() || null,
      ],
    );

    const breedingEvent = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "BREEDING_EVENT_CREATED",
      entity_name: "breeding_event",
      entity_id: breedingEvent.breeding_event_id,
      details: {
        animal_id: animal.animal_id,
        tag_number: animal.tag_number,
        event_type: normalizedType,
        event_date,
        expected_due_date: expected_due_date || null,
      },
      ip_address: req.ip,
    });

    return res.status(201).json({
      message: "Breeding event recorded successfully.",
      breeding_event: breedingEvent,
    });
  } catch (error) {
    next(error);
  }
}

// UPDATE a breeding event
export async function updateBreedingEvent(req, res, next) {
  try {
    const { id } = req.params;

    const {
      animal_id,
      event_type,
      event_date,
      sire_reference,
      expected_due_date,
      outcome,
      notes,
    } = req.body;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid breeding event ID.",
      });
    }

    // Retrieve the existing event
    const existingResult = await pool.query(
      `SELECT be.*, a.farm_id
       FROM breeding_event be
       JOIN animal a ON be.animal_id = a.animal_id
       WHERE be.breeding_event_id = $1`,
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Breeding event not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this breeding event.",
      });
    }

    const validTypes = [
      "HEAT",
      "SERVICE",
      "PREGNANCY_CHECK",
      "CALVING",
      "OTHER",
    ];

    const newAnimalId =
      animal_id === undefined ? existing.animal_id : animal_id;

    const newEventType =
      event_type === undefined
        ? existing.event_type
        : String(event_type).toUpperCase();

    const newEventDate =
      event_date === undefined
        ? existing.event_date.toISOString().slice(0, 10)
        : event_date;

    const newDueDate =
      expected_due_date === undefined
        ? existing.expected_due_date?.toISOString().slice(0, 10) || null
        : expected_due_date;

    const newSireReference =
      sire_reference === undefined ? existing.sire_reference : sire_reference;

    const newOutcome = outcome === undefined ? existing.outcome : outcome;

    const newNotes = notes === undefined ? existing.notes : notes;

    if (!/^\d+$/.test(String(newAnimalId)) || Number(newAnimalId) <= 0) {
      return res.status(400).json({
        message: "Invalid animal ID.",
      });
    }

    if (!validTypes.includes(newEventType)) {
      return res.status(400).json({
        message: "Invalid breeding event type.",
        valid_types: validTypes,
      });
    }

    if (!isValidDate(newEventDate)) {
      return res.status(400).json({
        message: "Invalid event date. Use YYYY-MM-DD.",
      });
    }

    if (newDueDate && !isValidDate(newDueDate)) {
      return res.status(400).json({
        message: "Invalid expected due date. Use YYYY-MM-DD.",
      });
    }

    if (newDueDate && newDueDate < newEventDate) {
      return res.status(400).json({
        message: "Expected due date cannot be earlier than the event date.",
      });
    }

    if (
      newSireReference !== null &&
      (typeof newSireReference !== "string" || newSireReference.length > 120)
    ) {
      return res.status(400).json({
        message: "Sire reference must not exceed 120 characters.",
      });
    }

    if (newOutcome !== null && typeof newOutcome !== "string") {
      return res.status(400).json({
        message: "Outcome must be text.",
      });
    }

    if (newNotes !== null && typeof newNotes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    // Verify the selected animal and its farm
    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, tag_number, status
       FROM animal
       WHERE animal_id = $1`,
      [newAnimalId],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(animal.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot assign this event to an animal outside your farm.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Cannot assign a breeding event to an inactive animal.",
      });
    }

    const result = await pool.query(
      `UPDATE breeding_event
       SET
         animal_id = $1,
         event_type = $2,
         event_date = $3,
         sire_reference = $4,
         expected_due_date = $5,
         outcome = $6,
         notes = $7
       WHERE breeding_event_id = $8
       RETURNING *`,
      [
        newAnimalId,
        newEventType,
        newEventDate,
        newSireReference?.trim() || null,
        newDueDate,
        newOutcome?.trim() || null,
        newNotes?.trim() || null,
        id,
      ],
    );

    const updatedEvent = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "BREEDING_EVENT_UPDATED",
      entity_name: "breeding_event",
      entity_id: id,
      details: {
        previous: existing,
        updated: updatedEvent,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Breeding event updated successfully.",
      breeding_event: updatedEvent,
    });
  } catch (error) {
    next(error);
  }
}

// DELETE a breeding event
export async function deleteBreedingEvent(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid breeding event ID.",
      });
    }

    const values = [id];

    let query = `
      DELETE FROM breeding_event be
      USING animal a
      WHERE be.animal_id = a.animal_id
        AND be.breeding_event_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      values.push(req.user.farm_id);
      query += ` AND a.farm_id = $${values.length}`;
    }

    query += " RETURNING be.*";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Breeding event not found.",
      });
    }

    const deletedEvent = result.rows[0];

    const farmResult = await pool.query(
      "SELECT farm_id FROM animal WHERE animal_id = $1",
      [deletedEvent.animal_id],
    );

    await logAudit({
      user_id: req.user.user_id,
      farm_id: farmResult.rows[0]?.farm_id ?? null,
      action: "BREEDING_EVENT_DELETED",
      entity_name: "breeding_event",
      entity_id: deletedEvent.breeding_event_id,
      details: {
        animal_id: deletedEvent.animal_id,
        event_type: deletedEvent.event_type,
        event_date: deletedEvent.event_date,
        expected_due_date: deletedEvent.expected_due_date,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Breeding event deleted successfully.",
      breeding_event: deletedEvent,
    });
  } catch (error) {
    next(error);
  }
}

// GET breeding summary
export async function getBreedingSummary(req, res, next) {
  try {
    const { start_date, end_date } = req.query;
    const isAdmin = req.user.role === "ADMINISTRATOR";

    if (!isAdmin && !req.user.farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm.",
      });
    }

    if (start_date && !isValidDate(start_date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid start date. Use YYYY-MM-DD.",
      });
    }

    if (end_date && !isValidDate(end_date)) {
      return res.status(400).json({
        success: false,
        message: "Invalid end date. Use YYYY-MM-DD.",
      });
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be later than end date.",
      });
    }

    // Build filters for breeding events.
    const conditions = [];
    const values = [];

    if (!isAdmin) {
      values.push(req.user.farm_id);
      conditions.push(`a.farm_id = $${values.length}`);
    }

    if (start_date) {
      values.push(start_date);
      conditions.push(`be.event_date >= $${values.length}::date`);
    }

    if (end_date) {
      values.push(end_date);
      conditions.push(`be.event_date <= $${values.length}::date`);
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    // Overall breeding statistics for the selected period.
    const summaryQuery = `
      SELECT
        COUNT(be.breeding_event_id)::int AS total_events,

        COUNT(be.breeding_event_id)
          FILTER (WHERE be.event_type = 'HEAT')::int AS heat_events,

        COUNT(be.breeding_event_id)
          FILTER (WHERE be.event_type = 'SERVICE')::int AS service_events,

        COUNT(be.breeding_event_id)
          FILTER (WHERE be.event_type = 'PREGNANCY_CHECK')::int
          AS pregnancy_checks,

        COUNT(be.breeding_event_id)
          FILTER (WHERE be.event_type = 'CALVING')::int AS calving_events,

        COUNT(be.breeding_event_id)
          FILTER (WHERE be.event_type = 'OTHER')::int AS other_events,

        COUNT(DISTINCT be.animal_id)::int AS animals_involved

      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      ${whereClause}
    `;

    // Breakdown of events by type.
    const eventTypesQuery = `
      SELECT
        be.event_type,
        COUNT(*)::int AS total_events
      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      ${whereClause}
      GROUP BY be.event_type
      ORDER BY total_events DESC
    `;

    // Animals with the most recorded breeding activity.
    const animalActivityQuery = `
      SELECT
        be.animal_id,
        a.tag_number,
        a.name AS animal_name,
        COUNT(*)::int AS total_events,
        MAX(be.event_date) AS last_event_date
      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      ${whereClause}
      GROUP BY be.animal_id, a.tag_number, a.name
      ORDER BY total_events DESC, last_event_date DESC
      LIMIT 10
    `;

    // Upcoming and overdue due-date records.
    // These remain independent of the selected event reporting period.
    const dueConditions = ["be.expected_due_date IS NOT NULL"];
    const dueValues = [];

    if (!isAdmin) {
      dueValues.push(req.user.farm_id);
      dueConditions.push(`a.farm_id = $${dueValues.length}`);
    }

    const dueDatesQuery = `
      SELECT
        COUNT(*) FILTER (
          WHERE be.expected_due_date >= CURRENT_DATE
            AND be.expected_due_date <= CURRENT_DATE + 30
        )::int AS upcoming_due_events,

        COUNT(*) FILTER (
          WHERE be.expected_due_date < CURRENT_DATE
        )::int AS overdue_due_events

      FROM breeding_event be
      JOIN animal a ON be.animal_id = a.animal_id
      WHERE ${dueConditions.join(" AND ")}
    `;

    const [
      summaryResult,
      eventTypesResult,
      animalActivityResult,
      dueDatesResult,
    ] = await Promise.all([
      pool.query(summaryQuery, values),
      pool.query(eventTypesQuery, values),
      pool.query(animalActivityQuery, values),
      pool.query(dueDatesQuery, dueValues),
    ]);

    return res.status(200).json({
      success: true,

      filters: {
        start_date: start_date || null,
        end_date: end_date || null,
      },

      summary: {
        ...summaryResult.rows[0],
        ...dueDatesResult.rows[0],
      },

      events_by_type: eventTypesResult.rows,
      animal_activity: animalActivityResult.rows,
    });
  } catch (error) {
    next(error);
  }
}
