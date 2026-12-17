import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

const validSexes = ["MALE", "FEMALE", "UNKNOWN"];

function isValidId(id) {
  return /^\d+$/.test(String(id)) && Number(id) > 0;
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

      if (
        field === "status" &&
        (typeof value !== "string" || !value.trim() || value.length > 30)
      ) {
        return res.status(400).json({
          success: false,
          message: "Provide a valid animal status",
        });
      }
    }

    const setClause = updates
      .map((field, index) => `${field} = $${index + 1}`)
      .join(", ");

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
           SET status = 'INACTIVE'
           WHERE animal_id = $1
           RETURNING *`
        : `UPDATE animal
           SET status = 'INACTIVE'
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
