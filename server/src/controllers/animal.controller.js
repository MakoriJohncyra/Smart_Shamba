import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
import { toDateString } from "../services/decision-support.service.js";

const validSexes = ["MALE", "FEMALE", "UNKNOWN"];

function isValidId(id) {
  return /^\d+$/.test(String(id)) && Number(id) > 0;
}

function isValidDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

// GET /api/v1/animals
export async function getAnimals(req, res, next) {
  try {
    const isAdmin = req.user.role === "ADMINISTRATOR";
    const { farm_id } = req.query;

    if (farm_id && !isValidId(farm_id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid farm ID",
      });
    }

    if (!isAdmin && !req.user.farm_id) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm",
      });
    }

    let result;

    if (isAdmin && farm_id) {
      result = await pool.query(
        `SELECT * FROM animal
         WHERE farm_id = $1
         ORDER BY created_at DESC`,
        [farm_id],
      );
    } else if (isAdmin) {
      result = await pool.query(
        `SELECT * FROM animal ORDER BY created_at DESC`,
      );
    } else {
      result = await pool.query(
        `SELECT * FROM animal
         WHERE farm_id = $1
         ORDER BY created_at DESC`,
        [req.user.farm_id],
      );
    }

    return res.status(200).json({
      success: true,
      count: result.rows.length,
      animals: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/v1/animals/:id
export async function getAnimalById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    const isAdmin = req.user.role === "ADMINISTRATOR";

    const result = await pool.query(
      isAdmin
        ? `SELECT * FROM animal WHERE animal_id = $1`
        : `SELECT * FROM animal
           WHERE animal_id = $1 AND farm_id = $2`,
      isAdmin ? [id] : [id, req.user.farm_id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      animal: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/v1/animals/:id/history
// Return the complete animal record only after confirming farm access.
export async function getAnimalHistory(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    const animalResult = await pool.query(
      `SELECT
         a.*,
         c.calf_id,
         c.birth_weight_kg,
         c.weaning_date,
         c.weaning_weight_kg,
         c.herd_entry_date,
         dam.animal_id AS dam_id,
         dam.tag_number AS dam_tag_number,
         dam.name AS dam_name,
         sire.animal_id AS sire_id,
         sire.tag_number AS sire_tag_number,
         sire.name AS sire_name
       FROM animal a
       LEFT JOIN calf c ON c.animal_id = a.animal_id
       LEFT JOIN animal dam ON dam.animal_id = c.mother_animal_id
       LEFT JOIN animal sire ON sire.animal_id = c.father_animal_id
       WHERE a.animal_id = $1
         AND ($2 = 'ADMINISTRATOR' OR a.farm_id = $3)`,
      [id, req.user.role, req.user.farm_id ?? null],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found or access denied",
      });
    }

    const animal = animalResult.rows[0];
    const params = [id];

    const [
      milkResult,
      feedResult,
      breedingResult,
      healthResult,
      vaccinationResult,
      growthResult,
      salesResult,
      offspringResult,
    ] = await Promise.all([
      pool.query(
        `SELECT mr.*, u.full_name AS recorded_by_name
         FROM milk_record mr
         LEFT JOIN "user" u ON u.user_id = mr.recorded_by
         WHERE mr.animal_id = $1
         ORDER BY mr.record_date DESC, mr.milk_record_id DESC`,
        params,
      ),
      pool.query(
        `SELECT fr.*, u.full_name AS recorded_by_name
         FROM feed_record fr
         LEFT JOIN "user" u ON u.user_id = fr.recorded_by
         WHERE fr.animal_id = $1
         ORDER BY fr.recorded_at DESC, fr.feed_record_id DESC`,
        params,
      ),
      pool.query(
        `SELECT be.*, u.full_name AS recorded_by_name
         FROM breeding_event be
         LEFT JOIN "user" u ON u.user_id = be.recorded_by
         WHERE be.animal_id = $1
         ORDER BY be.event_date DESC, be.breeding_event_id DESC`,
        params,
      ),
      pool.query(
        `SELECT hr.*, u.full_name AS attended_by_name
         FROM health_record hr
         LEFT JOIN "user" u ON u.user_id = hr.attended_by
         WHERE hr.animal_id = $1
         ORDER BY hr.visit_date DESC, hr.health_record_id DESC`,
        params,
      ),
      pool.query(
        `SELECT vr.*, u.full_name AS administered_by_name
         FROM vaccination_record vr
         LEFT JOIN "user" u ON u.user_id = vr.administered_by
         WHERE vr.animal_id = $1
         ORDER BY vr.vaccination_date DESC, vr.vaccination_record_id DESC`,
        params,
      ),
      pool.query(
        `SELECT *
         FROM growth_record
         WHERE animal_id = $1
         ORDER BY measured_on DESC, growth_record_id DESC`,
        params,
      ),
      pool.query(
        `SELECT s.*, u.full_name AS recorded_by_name
         FROM sale s
         LEFT JOIN "user" u ON u.user_id = s.recorded_by
         WHERE s.animal_id = $1
         ORDER BY s.sale_date DESC, s.sale_id DESC`,
        params,
      ),
      pool.query(
        `SELECT
           c.*,
           child.tag_number AS calf_tag_number,
           child.name AS calf_name,
           child.breed AS calf_breed,
           child.sex AS calf_sex
         FROM calf c
         LEFT JOIN animal child ON child.animal_id = c.animal_id
         WHERE (c.mother_animal_id = $1 OR c.father_animal_id = $1)
           AND c.farm_id = $2
         ORDER BY c.birth_date DESC, c.calf_id DESC`,
        [id, animal.farm_id],
      ),
    ]);

    return res.status(200).json({
      success: true,
      animal,
      history: {
        milk: milkResult.rows,
        feeding: feedResult.rows,
        breeding: breedingResult.rows,
        health: healthResult.rows,
        vaccinations: vaccinationResult.rows,
        growth: growthResult.rows,
        sales: salesResult.rows,
        offspring: offspringResult.rows,
      },
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/v1/animals
export async function createAnimal(req, res, next) {
  try {
    const { farm_id, tag_number, name, species, breed, sex, date_of_birth } =
      req.body;

    const isAdmin = req.user.role === "ADMINISTRATOR";

    // Determine which farm the animal belongs to.
    const targetFarmId = isAdmin ? farm_id : req.user.farm_id;

    if (!targetFarmId || !isValidId(targetFarmId)) {
      return res.status(400).json({
        success: false,
        message: isAdmin
          ? "A valid farm_id is required"
          : "You are not assigned to a farm",
      });
    }

    if (!tag_number || !String(tag_number).trim()) {
      return res.status(400).json({
        success: false,
        message: "Animal tag number is required",
      });
    }

    if (String(tag_number).trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Tag number cannot exceed 60 characters",
      });
    }

    if (!species || !String(species).trim()) {
      return res.status(400).json({
        success: false,
        message: "Animal species is required",
      });
    }

    if (sex && !validSexes.includes(sex)) {
      return res.status(400).json({
        success: false,
        message: "Sex must be MALE, FEMALE or UNKNOWN",
      });
    }

    if (
      date_of_birth &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth) ||
        Number.isNaN(Date.parse(`${date_of_birth}T00:00:00Z`)) ||
        new Date(`${date_of_birth}T00:00:00Z`).toISOString().slice(0, 10) !==
          date_of_birth)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid date of birth. Use YYYY-MM-DD",
      });
    }

    const result = await pool.query(
      `INSERT INTO animal
        (farm_id, tag_number, name, species, breed, sex, date_of_birth)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        targetFarmId,
        String(tag_number).trim(),
        name?.trim() || null,
        String(species).trim(),
        breed?.trim() || null,
        sex || "UNKNOWN",
        date_of_birth || null,
      ],
    );
    const animal = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: targetFarmId,
      action: "ANIMAL_CREATED",
      entity_name: "animal",
      entity_id: animal.animal_id,
      details: {
        tag_number: animal.tag_number,
        name: animal.name,
        species: animal.species,
        breed: animal.breed,
        sex: animal.sex,
      },
      ip_address: req.ip,
    });
    return res.status(201).json({
      success: true,
      message: "Animal registered successfully",
      animal,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This tag number is already registered on this farm",
      });
    }

    if (error.code === "23503") {
      return res.status(404).json({
        success: false,
        message: "The specified farm does not exist",
      });
    }

    next(error);
  }
}

// PUT /api/v1/animals/:id
export async function updateAnimal(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    const allowedFields = [
      "tag_number",
      "name",
      "species",
      "breed",
      "sex",
      "date_of_birth",
      "status",
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (Object.hasOwn(req.body, field)) {
        updates.push(field);
        values.push(req.body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one field to update",
      });
    }

    for (let i = 0; i < updates.length; i++) {
      const field = updates[i];
      const value = values[i];

      if (
        field === "tag_number" &&
        (typeof value !== "string" || !value.trim() || value.trim().length > 60)
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide a valid tag number (maximum 60 characters)",
        });
      }

      if (field === "species" && (typeof value !== "string" || !value.trim())) {
        return res.status(400).json({
          success: false,
          message: "Species cannot be empty",
        });
      }

      if (field === "sex" && !validSexes.includes(value)) {
        return res.status(400).json({
          success: false,
          message: "Sex must be MALE, FEMALE or UNKNOWN",
        });
      }

      if (
        field === "date_of_birth" &&
        value !== null &&
        (typeof value !== "string" ||
          !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
          Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ||
          new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) !== value)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid date of birth. Use YYYY-MM-DD",
        });
      }

      if (
        ["name", "breed", "tag_number", "species"].includes(field) &&
        value !== null &&
        typeof value !== "string"
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} must be text`,
        });
      }

      if (field === "status" && !["ACTIVE", "INACTIVE"].includes(value)) {
        return res.status(400).json({
          success: false,
          message: value === "DECEASED"
            ? "Use the deceased workflow to record or update a death."
            : "Animal status must be ACTIVE or INACTIVE.",
        });
      }
    }

    const setClause = [
      ...updates.map((field, index) => `${field} = $${index + 1}`),
      ...(updates.includes("status")
        ? ["death_date = NULL", "cause_of_death = NULL", "death_notes = NULL"]
        : []),
    ].join(", ");

    const isAdmin = req.user.role === "ADMINISTRATOR";

    values.push(id);

    let whereClause = `animal_id = $${values.length}`;

    if (!isAdmin) {
      values.push(req.user.farm_id);
      whereClause += ` AND farm_id = $${values.length}`;
    }

    const result = await pool.query(
      `UPDATE animal
       SET ${setClause}
       WHERE ${whereClause}
       RETURNING *`,
      values.map((value, index) =>
        updates[index] === "tag_number" ||
        updates[index] === "species" ||
        updates[index] === "name" ||
        updates[index] === "breed"
          ? (value?.trim() ?? null)
          : value,
      ),
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found or access denied",
      });
    }
    const animal = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "ANIMAL_UPDATED",
      entity_name: "animal",
      entity_id: animal.animal_id,
      details: {
        updated_fields: updates,
        updated_values: Object.fromEntries(
          updates.map((field, index) => [field, animal[field]]),
        ),
      },
      ip_address: req.ip,
    });
    return res.status(200).json({
      success: true,
      message: "Animal updated successfully",
      animal,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "This tag number is already registered on this farm",
      });
    }

    next(error);
  }
}

// PATCH /api/v1/animals/:id/deceased
export async function markAnimalDeceased(req, res, next) {
  try {
    const { id } = req.params;
    const { death_date, cause_of_death, death_notes } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    if (!isValidDateOnly(death_date)) {
      return res.status(400).json({
        success: false,
        message: "A valid death date is required in YYYY-MM-DD format.",
      });
    }

    if (death_date > toDateString()) {
      return res.status(400).json({
        success: false,
        message: "Death date cannot be in the future.",
      });
    }

    if (
      cause_of_death !== undefined &&
      cause_of_death !== null &&
      (typeof cause_of_death !== "string" || cause_of_death.trim().length > 180)
    ) {
      return res.status(400).json({
        success: false,
        message: "Cause of death must be text of at most 180 characters.",
      });
    }

    if (
      death_notes !== undefined &&
      death_notes !== null &&
      (typeof death_notes !== "string" || death_notes.trim().length > 2000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Death notes must be text of at most 2,000 characters.",
      });
    }

    const existingResult = await pool.query(
      `SELECT animal_id, farm_id, tag_number, name, status, date_of_birth
       FROM animal
       WHERE animal_id = $1
         AND ($2 = 'ADMINISTRATOR' OR farm_id = $3)`,
      [id, req.user.role, req.user.farm_id ?? null],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found or access denied",
      });
    }

    const existing = existingResult.rows[0];
    const birthDate = existing.date_of_birth instanceof Date
      ? toDateString(existing.date_of_birth)
      : String(existing.date_of_birth || "").slice(0, 10);

    if (birthDate && death_date < birthDate) {
      return res.status(400).json({
        success: false,
        message: "Death date cannot be earlier than the animal's date of birth.",
      });
    }

    const result = await pool.query(
      `UPDATE animal
       SET status = 'DECEASED',
           death_date = $1,
           cause_of_death = $2,
           death_notes = $3
       WHERE animal_id = $4
       RETURNING *`,
      [
        death_date,
        cause_of_death?.trim() || null,
        death_notes?.trim() || null,
        id,
      ],
    );

    const animal = result.rows[0];
    const wasAlreadyDeceased = existing.status === "DECEASED";

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: wasAlreadyDeceased
        ? "ANIMAL_DEATH_RECORD_UPDATED"
        : "ANIMAL_MARKED_DECEASED",
      entity_name: "animal",
      entity_id: animal.animal_id,
      details: {
        tag_number: animal.tag_number,
        previous_status: existing.status,
        new_status: animal.status,
        death_date: animal.death_date,
        cause_of_death: animal.cause_of_death,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: wasAlreadyDeceased
        ? "Death record updated successfully."
        : "Animal marked as deceased. Its history has been preserved.",
      animal,
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/v1/animals/:id
// Deactivate instead of permanently deleting.
export async function deleteAnimal(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID",
      });
    }

    const isAdmin = req.user.role === "ADMINISTRATOR";

    const result = await pool.query(
      isAdmin
        ? `UPDATE animal
           SET status = 'INACTIVE',
               death_date = NULL,
               cause_of_death = NULL,
               death_notes = NULL
           WHERE animal_id = $1
           RETURNING *`
        : `UPDATE animal
           SET status = 'INACTIVE',
               death_date = NULL,
               cause_of_death = NULL,
               death_notes = NULL
           WHERE animal_id = $1 AND farm_id = $2
           RETURNING *`,
      isAdmin ? [id] : [id, req.user.farm_id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found or access denied",
      });
    }
    const animal = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "ANIMAL_DEACTIVATED",
      entity_name: "animal",
      entity_id: animal.animal_id,
      details: {
        tag_number: animal.tag_number,
        name: animal.name,
        previous_status: "ACTIVE",
        new_status: animal.status,
      },
      ip_address: req.ip,
    });
    return res.status(200).json({
      success: true,
      message: "Animal deactivated successfully",
      animal,
    });
  } catch (error) {
    next(error);
  }
}
