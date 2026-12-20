import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

const ADMIN = "ADMINISTRATOR";

function isValidId(value) {
  return /^\d+$/.test(String(value)) && Number(value) > 0;
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function isValidWeight(value) {
  return (
    value !== null &&
    value !== undefined &&
    value !== "" &&
    /^\d+(\.\d{1,2})?$/.test(String(value)) &&
    Number(value) > 0 &&
    Number(value) <= 999999.99
  );
}

function isOptionalWeight(value) {
  return (
    value === undefined ||
    value === null ||
    value === "" ||
    isValidWeight(value)
  );
}

function hasFarmAccess(req, farmId) {
  return req.user.role === ADMIN || Number(req.user.farm_id) === Number(farmId);
}

function calfSelectQuery() {
  return `
    SELECT
      c.*,
      f.farm_name,

      calf_animal.tag_number AS calf_tag_number,
      calf_animal.name AS calf_name,
      calf_animal.species AS calf_species,
      calf_animal.breed AS calf_breed,
      calf_animal.sex AS calf_sex,
      calf_animal.status AS calf_status,

      mother.tag_number AS mother_tag_number,
      mother.name AS mother_name,

      father.tag_number AS father_tag_number,
      father.name AS father_name

    FROM calf c
    JOIN farm f ON f.farm_id = c.farm_id
    LEFT JOIN animal calf_animal
      ON calf_animal.animal_id = c.animal_id
    LEFT JOIN animal mother
      ON mother.animal_id = c.mother_animal_id
    LEFT JOIN animal father
      ON father.animal_id = c.father_animal_id
  `;
}

async function validateParents(client, farmId, birthDate, motherId, fatherId) {
  const parents = {};

  for (const [field, id, expectedSex] of [
    ["mother_animal_id", motherId, "FEMALE"],
    ["father_animal_id", fatherId, "MALE"],
  ]) {
    if (id === undefined || id === null || id === "") {
      parents[field] = null;
      continue;
    }

    if (!isValidId(id)) {
      return {
        error: `Invalid ${field}.`,
      };
    }

    const result = await client.query(
      `SELECT animal_id, farm_id, sex, date_of_birth
       FROM animal
       WHERE animal_id = $1`,
      [id],
    );

    if (result.rows.length === 0) {
      return {
        error: `${field} does not exist.`,
      };
    }

    const parent = result.rows[0];

    if (Number(parent.farm_id) !== Number(farmId)) {
      return {
        error: `${field} must belong to the calf's farm.`,
      };
    }

    if (parent.sex !== expectedSex) {
      return {
        error:
          field === "mother_animal_id"
            ? "The dam must be a female animal."
            : "The sire must be a male animal.",
      };
    }

    if (
      parent.date_of_birth &&
      new Date(parent.date_of_birth) > new Date(`${birthDate}T00:00:00Z`)
    ) {
      return {
        error: `${field} cannot have a birth date after the calf's birth date.`,
      };
    }

    parents[field] = Number(id);
  }

  return { parents };
}

// GET all calves
export async function getCalves(req, res, next) {
  try {
    const { mother_animal_id, father_animal_id, start_date, end_date } =
      req.query;

    const conditions = [];
    const values = [];

    if (req.user.role !== ADMIN) {
      values.push(req.user.farm_id);
      conditions.push(`c.farm_id = $${values.length}`);
    }

    for (const [field, value] of [
      ["mother_animal_id", mother_animal_id],
      ["father_animal_id", father_animal_id],
    ]) {
      if (value !== undefined) {
        if (!isValidId(value)) {
          return res.status(400).json({
            message: `Invalid ${field}.`,
          });
        }

        values.push(value);
        conditions.push(`c.${field} = $${values.length}`);
      }
    }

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

    let query = calfSelectQuery();

    if (conditions.length) {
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

// GET one calf
export async function getCalfById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    const values = [id];

    let query = `${calfSelectQuery()} WHERE c.calf_id = $1`;

    if (req.user.role !== ADMIN) {
      values.push(req.user.farm_id);
      query += ` AND c.farm_id = $${values.length}`;
    }

    const result = await pool.query(query, values);

    if (!result.rows.length) {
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

// REGISTER calf birth and linked animal in one transaction
export async function createCalf(req, res, next) {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    const {
      farm_id,
      animal_id,
      tag_number,
      name,
      species = "Cattle",
      breed,
      sex,
      mother_animal_id,
      father_animal_id,
      birth_date,
      birth_weight_kg,
      notes,
    } = req.body;

    const targetFarmId = req.user.role === ADMIN ? farm_id : req.user.farm_id;

    if (!isValidId(targetFarmId)) {
      return res.status(400).json({
        message: "A valid farm ID is required.",
      });
    }

    if (!isValidDate(birth_date)) {
      return res.status(400).json({
        message: "A valid birth date in YYYY-MM-DD format is required.",
      });
    }

    const today = new Date().toISOString().slice(0, 10);

    if (birth_date > today) {
      return res.status(400).json({
        message: "Birth date cannot be in the future.",
      });
    }

    if (!isOptionalWeight(birth_weight_kg)) {
      return res.status(400).json({
        message: "Birth weight must be positive with up to two decimal places.",
      });
    }

    if (notes !== undefined && notes !== null && typeof notes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    await client.query("BEGIN");
    transactionStarted = true;

    const farmResult = await client.query(
      "SELECT farm_id FROM farm WHERE farm_id = $1",
      [targetFarmId],
    );

    if (!farmResult.rows.length) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(404).json({
        message: "Farm not found.",
      });
    }

    const parentValidation = await validateParents(
      client,
      targetFarmId,
      birth_date,
      mother_animal_id,
      father_animal_id,
    );

    if (parentValidation.error) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return res.status(400).json({
        message: parentValidation.error,
      });
    }

    let linkedAnimalId = null;

    if (animal_id !== undefined && animal_id !== null && animal_id !== "") {
      if (!isValidId(animal_id)) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      const existingAnimal = await client.query(
        `SELECT animal_id, farm_id, date_of_birth
         FROM animal
         WHERE animal_id = $1`,
        [animal_id],
      );

      if (!existingAnimal.rows.length) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          message: "The linked animal does not exist.",
        });
      }

      if (Number(existingAnimal.rows[0].farm_id) !== Number(targetFarmId)) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "The linked animal must belong to the selected farm.",
        });
      }

      linkedAnimalId = Number(animal_id);
    } else {
      // New calf registrations must create a linked animal record.
      if (
        typeof tag_number !== "string" ||
        !tag_number.trim() ||
        tag_number.trim().length > 60
      ) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message:
            "A valid animal tag number is required (maximum 60 characters).",
        });
      }

      if (!["MALE", "FEMALE", "UNKNOWN"].includes(sex)) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "Sex must be MALE, FEMALE or UNKNOWN.",
        });
      }

      if (typeof species !== "string" || !species.trim()) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "Species is required.",
        });
      }

      if (name !== undefined && name !== null && typeof name !== "string") {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "Animal name must be text.",
        });
      }

      if (breed !== undefined && breed !== null && typeof breed !== "string") {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(400).json({
          message: "Breed must be text.",
        });
      }

      const animalResult = await client.query(
        `INSERT INTO animal (
          farm_id,
          tag_number,
          name,
          species,
          breed,
          sex,
          date_of_birth,
          status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE')
        RETURNING animal_id`,
        [
          targetFarmId,
          tag_number.trim(),
          name?.trim() || null,
          species.trim(),
          breed?.trim() || null,
          sex,
          birth_date,
        ],
      );

      linkedAnimalId = animalResult.rows[0].animal_id;
    }

    const calfResult = await client.query(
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
        linkedAnimalId,
        parentValidation.parents.mother_animal_id,
        parentValidation.parents.father_animal_id,
        birth_date,
        birth_weight_kg || null,
        notes?.trim() || null,
      ],
    );

    const calf = calfResult.rows[0];

    await client.query("COMMIT");
    transactionStarted = false;

    await logAudit({
      user_id: req.user.user_id,
      farm_id: targetFarmId,
      action: "CALF_CREATED",
      entity_name: "calf",
      entity_id: calf.calf_id,
      details: {
        animal_id: linkedAnimalId,
        mother_animal_id: calf.mother_animal_id,
        father_animal_id: calf.father_animal_id,
        birth_date: calf.birth_date,
        birth_weight_kg: calf.birth_weight_kg,
      },
      ip_address: req.ip,
    });

    return res.status(201).json({
      message: "Calf and linked animal registered successfully.",
      calf,
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    if (error.code === "23505") {
      return res.status(409).json({
        message:
          "The animal tag already exists, or this animal is already registered as a calf.",
      });
    }

    next(error);
  } finally {
    client.release();
  }
}

// UPDATE calf birth and parent information
export async function updateCalf(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    const existingResult = await pool.query(
      "SELECT * FROM calf WHERE calf_id = $1",
      [id],
    );

    if (!existingResult.rows.length) {
      return res.status(404).json({
        message: "Calf not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (!hasFarmAccess(req, existing.farm_id)) {
      return res.status(403).json({
        message: "You cannot update this calf record.",
      });
    }

    const {
      mother_animal_id,
      father_animal_id,
      birth_date,
      birth_weight_kg,
      notes,
    } = req.body;

    const newBirthDate = birth_date ?? existing.birth_date;
    const newWeight =
      birth_weight_kg === undefined
        ? existing.birth_weight_kg
        : birth_weight_kg;

    const newNotes = notes === undefined ? existing.notes : notes;

    if (!isValidDate(String(newBirthDate).slice(0, 10))) {
      return res.status(400).json({
        message: "Invalid birth date. Use YYYY-MM-DD.",
      });
    }

    if (
      String(newBirthDate).slice(0, 10) > new Date().toISOString().slice(0, 10)
    ) {
      return res.status(400).json({
        message: "Birth date cannot be in the future.",
      });
    }

    if (!isOptionalWeight(newWeight)) {
      return res.status(400).json({
        message: "Birth weight must be positive with up to two decimal places.",
      });
    }

    if (newNotes !== null && typeof newNotes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const parentValidation = await validateParents(
        client,
        existing.farm_id,
        String(newBirthDate).slice(0, 10),
        mother_animal_id === undefined
          ? existing.mother_animal_id
          : mother_animal_id,
        father_animal_id === undefined
          ? existing.father_animal_id
          : father_animal_id,
      );

      if (parentValidation.error) {
        await client.query("ROLLBACK");

        return res.status(400).json({
          message: parentValidation.error,
        });
      }

      const result = await client.query(
        `UPDATE calf
         SET
           mother_animal_id = $1,
           father_animal_id = $2,
           birth_date = $3,
           birth_weight_kg = $4,
           notes = $5
         WHERE calf_id = $6
         RETURNING *`,
        [
          parentValidation.parents.mother_animal_id,
          parentValidation.parents.father_animal_id,
          newBirthDate,
          newWeight || null,
          newNotes?.trim() || null,
          id,
        ],
      );

      await client.query(
        `UPDATE animal
         SET date_of_birth = $1
         WHERE animal_id = $2`,
        [newBirthDate, existing.animal_id],
      );

      await client.query("COMMIT");

      await logAudit({
        user_id: req.user.user_id,
        farm_id: existing.farm_id,
        action: "CALF_UPDATED",
        entity_name: "calf",
        entity_id: id,
        details: {
          previous: existing,
          updated: result.rows[0],
        },
        ip_address: req.ip,
      });

      return res.status(200).json({
        message: "Calf updated successfully.",
        calf: result.rows[0],
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
}

// RECORD OR UPDATE WEANING
export async function recordCalfWeaning(req, res, next) {
  try {
    const { id } = req.params;
    const { weaning_date, weaning_weight_kg, weaning_notes } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    if (!isValidDate(weaning_date)) {
      return res.status(400).json({
        message: "A valid weaning date in YYYY-MM-DD format is required.",
      });
    }

    if (
      weaning_weight_kg !== undefined &&
      weaning_weight_kg !== null &&
      !isValidWeight(weaning_weight_kg)
    ) {
      return res.status(400).json({
        message:
          "Weaning weight must be a positive number with up to two decimal places.",
      });
    }

    if (
      weaning_notes !== undefined &&
      weaning_notes !== null &&
      typeof weaning_notes !== "string"
    ) {
      return res.status(400).json({
        message: "Weaning notes must be text.",
      });
    }

    const result = await pool.query(
      `UPDATE calf c
       SET
         weaning_date = $1,
         weaning_weight_kg = $2,
         weaning_notes = $3,
         weaned_by = $4
       WHERE c.calf_id = $5
         AND ($6::boolean OR c.farm_id = $7)
         AND c.birth_date <= $1::date
         AND (
           c.herd_entry_date IS NULL
           OR c.herd_entry_date >= $1::date
         )
       RETURNING c.*`,
      [
        weaning_date,
        weaning_weight_kg || null,
        weaning_notes?.trim() || null,
        req.user.user_id,
        id,
        req.user.role === ADMIN,
        req.user.farm_id,
      ],
    );

    if (!result.rows.length) {
      const exists = await pool.query(
        "SELECT calf_id FROM calf WHERE calf_id = $1",
        [id],
      );

      return res.status(exists.rows.length ? 400 : 404).json({
        message: exists.rows.length
          ? "Weaning date conflicts with the calf's birth or herd-entry date."
          : "Calf not found.",
      });
    }

    const calf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: calf.farm_id,
      action: "CALF_WEANED",
      entity_name: "calf",
      entity_id: calf.calf_id,
      details: {
        weaning_date,
        weaning_weight_kg: calf.weaning_weight_kg,
        weaning_notes: calf.weaning_notes,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Calf weaning information recorded successfully.",
      calf,
    });
  } catch (error) {
    next(error);
  }
}

// RECORD HEIFER ENTRY INTO THE MAIN HERD
export async function recordCalfHerdEntry(req, res, next) {
  try {
    const { id } = req.params;
    const { herd_entry_date, herd_entry_notes } = req.body;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    if (!isValidDate(herd_entry_date)) {
      return res.status(400).json({
        message: "A valid herd-entry date in YYYY-MM-DD format is required.",
      });
    }

    if (
      herd_entry_notes !== undefined &&
      herd_entry_notes !== null &&
      typeof herd_entry_notes !== "string"
    ) {
      return res.status(400).json({
        message: "Herd-entry notes must be text.",
      });
    }

    const result = await pool.query(
      `UPDATE calf c
       SET
         herd_entry_date = $1,
         herd_entry_by = $2,
         herd_entry_notes = $3
       FROM animal a
       WHERE c.calf_id = $4
         AND c.animal_id = a.animal_id
         AND ($5::boolean OR c.farm_id = $6)
         AND a.sex = 'FEMALE'
         AND c.birth_date <= $1::date
         AND (
           c.weaning_date IS NULL
           OR c.weaning_date <= $1::date
         )
       RETURNING c.*`,
      [
        herd_entry_date,
        req.user.user_id,
        herd_entry_notes?.trim() || null,
        id,
        req.user.role === ADMIN,
        req.user.farm_id,
      ],
    );

    if (!result.rows.length) {
      const existing = await pool.query(
        `SELECT c.calf_id, a.sex
         FROM calf c
         LEFT JOIN animal a ON a.animal_id = c.animal_id
         WHERE c.calf_id = $1
           AND ($2::boolean OR c.farm_id = $3)`,
        [id, req.user.role === ADMIN, req.user.farm_id],
      );

      if (!existing.rows.length) {
        return res.status(404).json({
          message: "Calf not found.",
        });
      }

      if (existing.rows[0].sex !== "FEMALE") {
        return res.status(400).json({
          message:
            "Only female calves (heifers) can be transferred into the main herd.",
        });
      }

      return res.status(400).json({
        message:
          "Herd-entry date cannot precede the calf's birth or weaning date.",
      });
    }

    const calf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: calf.farm_id,
      action: "CALF_ENTERED_HERD",
      entity_name: "calf",
      entity_id: calf.calf_id,
      details: {
        animal_id: calf.animal_id,
        herd_entry_date,
        herd_entry_notes: calf.herd_entry_notes,
      },
      ip_address: req.ip,
    });

    return res.status(200).json({
      message: "Heifer successfully recorded as entering the main herd.",
      calf,
    });
  } catch (error) {
    next(error);
  }
}

// DELETE calf record
export async function deleteCalf(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        message: "Invalid calf ID.",
      });
    }

    const values = [id];

    let query = `
      DELETE FROM calf
      WHERE calf_id = $1
    `;

    if (req.user.role !== ADMIN) {
      values.push(req.user.farm_id);
      query += ` AND farm_id = $${values.length}`;
    }

    query += " RETURNING *";

    const result = await pool.query(query, values);

    if (!result.rows.length) {
      return res.status(404).json({
        message: "Calf not found.",
      });
    }

    const calf = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: calf.farm_id,
      action: "CALF_DELETED",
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

    return res.status(200).json({
      message: "Calf record deleted successfully.",
      calf,
    });
  } catch (error) {
    next(error);
  }
}
