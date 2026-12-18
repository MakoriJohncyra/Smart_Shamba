import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";

export async function getVaccinationRecords(req, res, next) {
  try {
    const {
      animal_id,
      vaccine_name,
      start_date,
      end_date,
      status,
    } = req.query;

    const conditions = [];
    const values = [];
    let index = 1;

    // Restrict non-administrators to their assigned farm
    if (req.user.role !== "ADMINISTRATOR") {
      conditions.push(`a.farm_id = $${index++}`);
      values.push(req.user.farm_id);
    }

    if (animal_id) {
      if (!/^\d+$/.test(animal_id)) {
        return res.status(400).json({
          message: "Invalid animal ID.",
        });
      }

      conditions.push(`vr.animal_id = $${index++}`);
      values.push(animal_id);
    }

    if (vaccine_name) {
      conditions.push(`vr.vaccine_name ILIKE $${index++}`);
      values.push(`%${vaccine_name.trim()}%`);
    }

    if (start_date) {
      conditions.push(`vr.vaccination_date >= $${index++}`);
      values.push(start_date);
    }

    if (end_date) {
      conditions.push(`vr.vaccination_date <= $${index++}`);
      values.push(end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    // Filter by vaccination status
    if (status === "UPCOMING") {
      conditions.push(`vr.next_due_date > CURRENT_DATE`);
    } else if (status === "OVERDUE") {
      conditions.push(`vr.next_due_date < CURRENT_DATE`);
    } else if (status === "DUE") {
      conditions.push(`vr.next_due_date = CURRENT_DATE`);
    } else if (status && status !== "ALL") {
      return res.status(400).json({
        message: "Invalid status. Use UPCOMING, OVERDUE, DUE or ALL.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
        vr.vaccination_record_id,
        vr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        vr.vaccine_name,
        vr.vaccination_date,
        vr.next_due_date,
        vr.administered_by,
        u.full_name AS administered_by_name,
        vr.batch_number,
        vr.notes,
        CASE
          WHEN vr.next_due_date IS NULL THEN 'NO_FOLLOW_UP'
          WHEN vr.next_due_date < CURRENT_DATE THEN 'OVERDUE'
          WHEN vr.next_due_date = CURRENT_DATE THEN 'DUE'
          ELSE 'UPCOMING'
        END AS vaccination_status
       FROM vaccination_record vr
       JOIN animal a ON vr.animal_id = a.animal_id
       LEFT JOIN "user" u ON vr.administered_by = u.user_id
       ${whereClause}
       ORDER BY vr.vaccination_date DESC,
                vr.vaccination_record_id DESC`,
      values
    );

    res.status(200).json({
      count: result.rows.length,
      vaccination_records: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

export async function getVaccinationRecordById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid vaccination record ID.",
      });
    }

    const values = [id];
    let farmCondition = "";

    if (req.user.role !== "ADMINISTRATOR") {
      farmCondition = "AND a.farm_id = $2";
      values.push(req.user.farm_id);
    }

    const result = await pool.query(
      `SELECT
        vr.vaccination_record_id,
        vr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        vr.vaccine_name,
        vr.vaccination_date,
        vr.next_due_date,
        vr.administered_by,
        u.full_name AS administered_by_name,
        vr.batch_number,
        vr.notes,
        CASE
          WHEN vr.next_due_date IS NULL THEN 'NO_FOLLOW_UP'
          WHEN vr.next_due_date < CURRENT_DATE THEN 'OVERDUE'
          WHEN vr.next_due_date = CURRENT_DATE THEN 'DUE'
          ELSE 'UPCOMING'
        END AS vaccination_status
       FROM vaccination_record vr
       JOIN animal a ON vr.animal_id = a.animal_id
       LEFT JOIN "user" u ON vr.administered_by = u.user_id
       WHERE vr.vaccination_record_id = $1
       ${farmCondition}`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Vaccination record not found.",
      });
    }

    res.status(200).json({
      vaccination_record: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}
export async function createVaccinationRecord(req, res, next) {
  try {
    const {
      animal_id,
      vaccine_name,
      vaccination_date,
      next_due_date,
      batch_number,
      notes,
    } = req.body;

    if (!animal_id || !/^\d+$/.test(String(animal_id))) {
      return res.status(400).json({
        message: "A valid animal ID is required.",
      });
    }

    if (
      typeof vaccine_name !== "string" ||
      !vaccine_name.trim() ||
      vaccine_name.trim().length > 150
    ) {
      return res.status(400).json({
        message: "A valid vaccine name is required (maximum 150 characters).",
      });
    }

    const isValidDate = (date) => {
      if (!date) return true;

      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    if (!isValidDate(vaccination_date) || !isValidDate(next_due_date)) {
      return res.status(400).json({
        message: "Invalid vaccination date or next due date.",
      });
    }

    if (!vaccination_date) {
      return res.status(400).json({
        message: "Vaccination date is required.",
      });
    }

    if (next_due_date && next_due_date < vaccination_date) {
      return res.status(400).json({
        message: "Next due date cannot be earlier than the vaccination date.",
      });
    }

    if (
      batch_number !== undefined &&
      batch_number !== null &&
      (typeof batch_number !== "string" || batch_number.trim().length > 100)
    ) {
      return res.status(400).json({
        message: "Batch number must not exceed 100 characters.",
      });
    }

    if (
      notes !== undefined &&
      notes !== null &&
      typeof notes !== "string"
    ) {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, tag_number, name, status
       FROM animal
       WHERE animal_id = $1`,
      [animal_id]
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
        message: "You cannot record vaccinations for this animal.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Vaccinations can only be recorded for active animals.",
      });
    }

    const result = await pool.query(
      `INSERT INTO vaccination_record (
        animal_id,
        vaccine_name,
        vaccination_date,
        next_due_date,
        administered_by,
        batch_number,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        animal_id,
        vaccine_name.trim(),
        vaccination_date,
        next_due_date || null,
        req.user.user_id,
        batch_number?.trim() || null,
        notes?.trim() || null,
      ]
    );

    const vaccinationRecord = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "VACCINATION_RECORD_CREATED",
      entity_name: "vaccination_record",
      entity_id: vaccinationRecord.vaccination_record_id,
      details: {
        animal_id: vaccinationRecord.animal_id,
        vaccine_name: vaccinationRecord.vaccine_name,
        vaccination_date: vaccinationRecord.vaccination_date,
        next_due_date: vaccinationRecord.next_due_date,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Vaccination record created successfully.",
      vaccination_record: vaccinationRecord,
    });
  } catch (error) {
    next(error);
  }
}
export async function updateVaccinationRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid vaccination record ID.",
      });
    }

    const existingResult = await pool.query(
      `SELECT vr.*, a.farm_id
       FROM vaccination_record vr
       JOIN animal a ON vr.animal_id = a.animal_id
       WHERE vr.vaccination_record_id = $1`,
      [id]
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Vaccination record not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this vaccination record.",
      });
    }

    const {
      animal_id,
      vaccine_name,
      vaccination_date,
      next_due_date,
      batch_number,
      notes,
    } = req.body;

    const isValidDate = (date) => {
      if (date === null || date === undefined || date === "") return true;

      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
    };

    const finalVaccinationDate = vaccination_date === undefined
      ? String(existing.vaccination_date).slice(0, 10)
      : vaccination_date;

    const finalNextDueDate = next_due_date === undefined
      ? existing.next_due_date
        ? String(existing.next_due_date).slice(0, 10)
        : null
      : next_due_date || null;

    if (
      !isValidDate(finalVaccinationDate) ||
      !isValidDate(finalNextDueDate)
    ) {
      return res.status(400).json({
        message: "Invalid vaccination date or next due date.",
      });
    }

    if (!finalVaccinationDate) {
      return res.status(400).json({
        message: "Vaccination date is required.",
      });
    }

    if (
      finalNextDueDate &&
      finalNextDueDate < finalVaccinationDate
    ) {
      return res.status(400).json({
        message: "Next due date cannot be earlier than the vaccination date.",
      });
    }

    const finalVaccineName = vaccine_name === undefined
      ? existing.vaccine_name
      : vaccine_name;

    if (
      typeof finalVaccineName !== "string" ||
      !finalVaccineName.trim() ||
      finalVaccineName.trim().length > 150
    ) {
      return res.status(400).json({
        message: "A valid vaccine name is required (maximum 150 characters).",
      });
    }

    const finalBatchNumber = batch_number === undefined
      ? existing.batch_number
      : batch_number?.trim() || null;

    if (
      finalBatchNumber !== null &&
      (typeof finalBatchNumber !== "string" ||
        finalBatchNumber.length > 100)
    ) {
      return res.status(400).json({
        message: "Batch number must not exceed 100 characters.",
      });
    }

    const finalNotes = notes === undefined
      ? existing.notes
      : notes?.trim() || null;

    if (finalNotes !== null && typeof finalNotes !== "string") {
      return res.status(400).json({
        message: "Notes must be text.",
      });
    }

    const finalAnimalId = animal_id === undefined
      ? existing.animal_id
      : animal_id;

    if (!/^\d+$/.test(String(finalAnimalId))) {
      return res.status(400).json({
        message: "Invalid animal ID.",
      });
    }

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, status
       FROM animal
       WHERE animal_id = $1`,
      [finalAnimalId]
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (Number(animal.farm_id) !== Number(existing.farm_id)) {
      return res.status(400).json({
        message: "The vaccination record cannot be moved to another farm.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Vaccinations can only be assigned to active animals.",
      });
    }

    const result = await pool.query(
      `UPDATE vaccination_record
       SET animal_id = $1,
           vaccine_name = $2,
           vaccination_date = $3,
           next_due_date = $4,
           batch_number = $5,
           notes = $6
       WHERE vaccination_record_id = $7
       RETURNING *`,
      [
        finalAnimalId,
        finalVaccineName.trim(),
        finalVaccinationDate,
        finalNextDueDate,
        finalBatchNumber,
        finalNotes,
        id,
      ]
    );

    const updated = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "VACCINATION_RECORD_UPDATED",
      entity_name: "vaccination_record",
      entity_id: id,
      details: {
        previous: {
          animal_id: existing.animal_id,
          vaccine_name: existing.vaccine_name,
          vaccination_date: existing.vaccination_date,
          next_due_date: existing.next_due_date,
        },
        updated: {
          animal_id: updated.animal_id,
          vaccine_name: updated.vaccine_name,
          vaccination_date: updated.vaccination_date,
          next_due_date: updated.next_due_date,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Vaccination record updated successfully.",
      vaccination_record: updated,
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteVaccinationRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid vaccination record ID.",
      });
    }

    const result = await pool.query(
      `DELETE FROM vaccination_record vr
       USING animal a
       WHERE vr.animal_id = a.animal_id
         AND vr.vaccination_record_id = $1
         AND (
           $2 = 'ADMINISTRATOR'
           OR a.farm_id = $3
         )
       RETURNING
         vr.vaccination_record_id,
         vr.animal_id,
         vr.vaccine_name,
         vr.vaccination_date,
         vr.next_due_date,
         a.farm_id`,
      [id, req.user.role, req.user.farm_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Vaccination record not found or access denied.",
      });
    }

    const deleted = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "VACCINATION_RECORD_DELETED",
      entity_name: "vaccination_record",
      entity_id: deleted.vaccination_record_id,
      details: {
        animal_id: deleted.animal_id,
        vaccine_name: deleted.vaccine_name,
        vaccination_date: deleted.vaccination_date,
        next_due_date: deleted.next_due_date,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Vaccination record deleted successfully.",
      vaccination_record: deleted,
    });
  } catch (error) {
    next(error);
  }
}