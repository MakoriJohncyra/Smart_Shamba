import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
// GET all calves
export async function getCalves(req, res, next) {
  try {
    const { mother_animal_id, father_animal_id, start_date, end_date } =
      req.query;

    const conditions = [];
    const values = [];

    let query = `
      SELECT
        c.calf_id,
        c.farm_id,
        f.farm_name,
        c.animal_id,
        calf_animal.tag_number AS calf_tag_number,
        calf_animal.name AS calf_name,
        c.mother_animal_id,
        mother.tag_number AS mother_tag_number,
        mother.name AS mother_name,
        c.father_animal_id,
        father.tag_number AS father_tag_number,
        father.name AS father_name,
        c.birth_date,
        c.birth_weight_kg,
        c.notes
      FROM calf c
      JOIN farm f ON c.farm_id = f.farm_id
      LEFT JOIN animal calf_animal ON c.animal_id = calf_animal.animal_id
      LEFT JOIN animal mother ON c.mother_animal_id = mother.animal_id
      LEFT JOIN animal father ON c.father_animal_id = father.animal_id
    `;

    // Restrict non-administrators to their assigned farm
    if (req.user.role !== "ADMINISTRATOR") {
      values.push(req.user.farm_id);
      conditions.push(`c.farm_id = $${values.length}`);
    }

    // Filter by mother
    if (mother_animal_id !== undefined) {
      if (!/^\d+$/.test(mother_animal_id) || Number(mother_animal_id) <= 0) {
        return res.status(400).json({
          message: "Invalid mother animal ID.",
        });
      }

      values.push(mother_animal_id);
      conditions.push(`c.mother_animal_id = $${values.length}`);
    }

    // Filter by father
    if (father_animal_id !== undefined) {
      if (!/^\d+$/.test(father_animal_id) || Number(father_animal_id) <= 0) {
        return res.status(400).json({
          message: "Invalid father animal ID.",
        });
      }

      values.push(father_animal_id);
      conditions.push(`c.father_animal_id = $${values.length}`);
    }

    // Filter by birth date range
    if (start_date !== undefined) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date. Use YYYY-MM-DD.",
        });
      }

      values.push(start_date);
      conditions.push(`c.birth_date >= $${values.length}::date`);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date. Use YYYY-MM-DD.",
        });
      }

      values.push(end_date);
      conditions.push(`c.birth_date <= $${values.length}::date`);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    if (conditions.length > 0) {
      query += ` WHERE ${conditions.join(" AND ")}`;
    }

    query += " ORDER BY c.birth_date DESC, c.calf_id DESC";

    const result = await pool.query(query, values);

    return res.status(200).json({
      count: result.rows.length,
      calves: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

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

// GET a single calf by ID
export async function getCalfById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    const values = [id];

    let query = `
      SELECT
        c.calf_id,
        c.farm_id,
        f.farm_name,
        c.animal_id,
        calf_animal.tag_number AS calf_tag_number,
        calf_animal.name AS calf_name,
        c.mother_animal_id,
        mother.tag_number AS mother_tag_number,
        mother.name AS mother_name,
        c.father_animal_id,
        father.tag_number AS father_tag_number,
        father.name AS father_name,
        c.birth_date,
        c.birth_weight_kg,
        c.notes
      FROM calf c
      JOIN farm f ON c.farm_id = f.farm_id
      LEFT JOIN animal calf_animal ON c.animal_id = calf_animal.animal_id
      LEFT JOIN animal mother ON c.mother_animal_id = mother.animal_id
      LEFT JOIN animal father ON c.father_animal_id = father.animal_id
      WHERE c.calf_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      values.push(req.user.farm_id);
      query += ` AND c.farm_id = $${values.length}`;
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Calf not found.",
      });
    }

    return res.status(200).json({
      calf: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// CREATE a calf record
export async function createCalf(req, res, next) {
  try {
    const {
      farm_id,
      animal_id,
      mother_animal_id,
      father_animal_id,
      birth_date,
      birth_weight_kg,
      notes,
    } = req.body;

    // Determine the target farm
    let targetFarmId;

    if (req.user.role === "ADMINISTRATOR") {
      targetFarmId = farm_id;
    } else {
      targetFarmId = req.user.farm_id;
    }

    if (
      !targetFarmId ||
      !/^\d+$/.test(String(targetFarmId)) ||
      Number(targetFarmId) <= 0
    ) {
      return res.status(400).json({
        message: "A valid farm ID is required.",
      });
    }

    if (!isValidDate(birth_date)) {
      return res.status(400).json({
        message: "A valid birth date in YYYY-MM-DD format is required.",
      });
    }

    // Validate optional birth weight
    if (
      birth_weight_kg !== undefined &&
      birth_weight_kg !== null &&
      (birth_weight_kg === "" ||
        !/^\d+(\.\d{1,2})?$/.test(String(birth_weight_kg)) ||
        Number(birth_weight_kg) <= 0 ||
        Number(birth_weight_kg) > 999999.99)
    ) {
      return res.status(400).json({
        message:
          "Birth weight must be a positive number with up to two decimal places.",
      });
    }

    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    // Validate farm existence
    const farmResult = await pool.query(
      "SELECT farm_id FROM farm WHERE farm_id = $1",
      [targetFarmId],
    );

    if (farmResult.rows.length === 0) {
      return res.status(404).json({
        message: "Farm not found.",
      });
    }

    // Validate optional animal and parent references
    const animalReferences = [
      { field: "animal_id", value: animal_id },
      { field: "mother_animal_id", value: mother_animal_id },
      { field: "father_animal_id", value: father_animal_id },
    ];

    for (const reference of animalReferences) {
      if (reference.value === undefined || reference.value === null) {
        continue;
      }

      if (
        !/^\d+$/.test(String(reference.value)) ||
        Number(reference.value) <= 0
      ) {
        return res.status(400).json({
          message: `Invalid ${reference.field}.`,
        });
      }

      const animalResult = await pool.query(
        `SELECT animal_id, farm_id
         FROM animal
         WHERE animal_id = $1`,
        [reference.value],
      );

      if (animalResult.rows.length === 0) {
        return res.status(404).json({
          message: `${reference.field} does not exist.`,
        });
      }

      if (Number(animalResult.rows[0].farm_id) !== Number(targetFarmId)) {
        return res.status(400).json({
          message: `${reference.field} must belong to the selected farm.`,
        });
      }
    }

    const result = await pool.query(
      `INSERT INTO calf (
        farm_id,
        animal_id,
        mother_animal_id,
        father_animal_id,
        birth_date,
        birth_weight_kg,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        targetFarmId,
        animal_id ?? null,
        mother_animal_id ?? null,
        father_animal_id ?? null,
        birth_date,
        birth_weight_kg ?? null,
        notes?.trim() || null,
      ],
    );

    const calf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: targetFarmId,
      action: "CALF_CREATED",
      entity_name: "calf",
      entity_id: calf.calf_id,
      details: {
        animal_id: calf.animal_id,
        mother_animal_id: calf.mother_animal_id,
        father_animal_id: calf.father_animal_id,
        birth_date: calf.birth_date,
        birth_weight_kg: calf.birth_weight_kg,
      },
      ip_address: req.ip,
    });

    return res.status(201).json({
      message: "Calf registered successfully.",
      calf,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "This animal is already registered as a calf.",
      });
    }

    next(error);
  }
}

// UPDATE a calf record
export async function updateCalf(req, res, next) {
  try {
    const { id } = req.params;

    const {
      animal_id,
      mother_animal_id,
      father_animal_id,
      birth_date,
      birth_weight_kg,
      notes,
    } = req.body;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    // Retrieve existing calf
    const existingResult = await pool.query(
      "SELECT * FROM calf WHERE calf_id = $1",
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Calf not found.",
      });
    }

    const existing = existingResult.rows[0];

    // Check farm access
    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this calf record.",
      });
    }

    // Retain existing values when fields are omitted
    const newAnimalId =
      animal_id === undefined ? existing.animal_id : animal_id;

    const newMotherId =
      mother_animal_id === undefined
        ? existing.mother_animal_id
        : mother_animal_id;

    const newFatherId =
      father_animal_id === undefined
        ? existing.father_animal_id
        : father_animal_id;

    const newBirthDate =
      birth_date === undefined ? existing.birth_date : birth_date;

    const newWeight =
      birth_weight_kg === undefined
        ? existing.birth_weight_kg
        : birth_weight_kg;

    const newNotes = notes === undefined ? existing.notes : notes;

    if (!isValidDate(newBirthDate)) {
      return res.status(400).json({
        message: "Invalid birth date. Use YYYY-MM-DD.",
      });
    }

    if (
      newWeight !== null &&
      (newWeight === "" ||
        !/^\d+(\.\d{1,2})?$/.test(String(newWeight)) ||
        Number(newWeight) <= 0 ||
        Number(newWeight) > 999999.99)
    ) {
      return res.status(400).json({
        message:
          "Birth weight must be a positive number with up to two decimal places.",
      });
    }

    if (newNotes !== null && typeof newNotes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    // Validate optional animal references
    const references = [
      { field: "animal_id", value: newAnimalId },
      { field: "mother_animal_id", value: newMotherId },
      { field: "father_animal_id", value: newFatherId },
    ];

    for (const reference of references) {
      if (reference.value === null) {
        continue;
      }

      if (
        !/^\d+$/.test(String(reference.value)) ||
        Number(reference.value) <= 0
      ) {
        return res.status(400).json({
          message: `Invalid ${reference.field}.`,
        });
      }

      const animalResult = await pool.query(
        `SELECT animal_id, farm_id
         FROM animal
         WHERE animal_id = $1`,
        [reference.value],
      );

      if (animalResult.rows.length === 0) {
        return res.status(404).json({
          message: `${reference.field} does not exist.`,
        });
      }

      if (Number(animalResult.rows[0].farm_id) !== Number(existing.farm_id)) {
        return res.status(400).json({
          message: `${reference.field} must belong to the calf's farm.`,
        });
      }
    }

    // Update calf
    const result = await pool.query(
      `UPDATE calf
       SET
         animal_id = $1,
         mother_animal_id = $2,
         father_animal_id = $3,
         birth_date = $4,
         birth_weight_kg = $5,
         notes = $6
       WHERE calf_id = $7
       RETURNING *`,
      [
        newAnimalId,
        newMotherId,
        newFatherId,
        newBirthDate,
        newWeight,
        newNotes?.trim() || null,
        id,
      ],
    );

    const updatedCalf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "CALF_UPDATED",
      entity_name: "calf",
      entity_id: id,
      details: {
        previous: existing,
        updated: updatedCalf,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Calf updated successfully.",
      calf: updatedCalf,
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "This animal is already linked to another calf record.",
      });
    }

    next(error);
  }
}

// DELETE a calf record
export async function deleteCalf(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id) || Number(id) <= 0) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    const values = [id];

    let query = `
      DELETE FROM calf
      WHERE calf_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      values.push(req.user.farm_id);
      query += ` AND farm_id = $${values.length}`;
    }

    query += " RETURNING *";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Calf not found.",
      });
    }

    const deletedCalf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deletedCalf.farm_id,
      action: "CALF_DELETED",
      entity_name: "calf",
      entity_id: deletedCalf.calf_id,
      details: {
        animal_id: deletedCalf.animal_id,
        mother_animal_id: deletedCalf.mother_animal_id,
        father_animal_id: deletedCalf.father_animal_id,
        birth_date: deletedCalf.birth_date,
        birth_weight_kg: deletedCalf.birth_weight_kg,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Calf record deleted successfully.",
      calf: deletedCalf,
    });
  } catch (error) {
    next(error);
  }
}
