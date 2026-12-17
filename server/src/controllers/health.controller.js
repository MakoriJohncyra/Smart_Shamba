import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
export async function getHealthRecords(req, res, next) {
  try {
    const { animal_id, start_date, end_date } = req.query;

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

      conditions.push(`hr.animal_id = $${index++}`);
      values.push(animal_id);
    }

    if (start_date) {
      conditions.push(`hr.visit_date >= $${index++}`);
      values.push(start_date);
    }

    if (end_date) {
      conditions.push(`hr.visit_date <= $${index++}`);
      values.push(end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const result = await pool.query(
      `SELECT
        hr.health_record_id,
        hr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        hr.attended_by,
        u.full_name AS attended_by_name,
        hr.visit_date,
        hr.symptoms,
        hr.diagnosis,
        hr.treatment,
        hr.follow_up_date,
        hr.notes,
        hr.created_at
       FROM health_record hr
       JOIN animal a ON hr.animal_id = a.animal_id
       LEFT JOIN "user" u ON hr.attended_by = u.user_id
       ${whereClause}
       ORDER BY hr.visit_date DESC, hr.health_record_id DESC`,
      values,
    );

    res.status(200).json({
      count: result.rows.length,
      health_records: result.rows,
    });
  } catch (error) {
    next(error);
  }
}
export async function getHealthRecordById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid health record ID.",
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
        hr.health_record_id,
        hr.animal_id,
        a.tag_number,
        a.name AS animal_name,
        hr.attended_by,
        u.full_name AS attended_by_name,
        hr.visit_date,
        hr.symptoms,
        hr.diagnosis,
        hr.treatment,
        hr.follow_up_date,
        hr.notes
       FROM health_record hr
       JOIN animal a ON hr.animal_id = a.animal_id
       LEFT JOIN "user" u ON hr.attended_by = u.user_id
       WHERE hr.health_record_id = $1
       ${farmCondition}`,
      values,
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Health record not found.",
      });
    }

    res.status(200).json({
      health_record: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}
export async function createHealthRecord(req, res, next) {
  try {
    const {
      animal_id,
      visit_date,
      symptoms,
      diagnosis,
      treatment,
      follow_up_date,
      notes,
    } = req.body;

    if (!animal_id || !/^\d+$/.test(String(animal_id))) {
      return res.status(400).json({
        message: "A valid animal ID is required.",
      });
    }

    const isValidDate = (date) => {
      if (!date) return true;
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    if (!isValidDate(visit_date) || !isValidDate(follow_up_date)) {
      return res.status(400).json({
        message: "Invalid visit date or follow-up date.",
      });
    }

    const finalVisitDate = visit_date || new Date().toISOString().slice(0, 10);

    if (follow_up_date && follow_up_date < finalVisitDate) {
      return res.status(400).json({
        message: "Follow-up date cannot be earlier than the visit date.",
      });
    }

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
        message: "You cannot record health information for this animal.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Health records can only be created for active animals.",
      });
    }

    const result = await pool.query(
      `INSERT INTO health_record (
        animal_id,
        attended_by,
        visit_date,
        symptoms,
        diagnosis,
        treatment,
        follow_up_date,
        notes
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        animal_id,
        req.user.user_id,
        finalVisitDate,
        symptoms?.trim() || null,
        diagnosis?.trim() || null,
        treatment?.trim() || null,
        follow_up_date || null,
        notes?.trim() || null,
      ],
    );

    const healthRecord = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "HEALTH_RECORD_CREATED",
      entity_name: "health_record",
      entity_id: healthRecord.health_record_id,
      details: {
        animal_id: healthRecord.animal_id,
        visit_date: healthRecord.visit_date,
        diagnosis: healthRecord.diagnosis,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Health record created successfully.",
      health_record: healthRecord,
    });
  } catch (error) {
    next(error);
  }
}
export async function updateHealthRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid health record ID.",
      });
    }

    const existingResult = await pool.query(
      `SELECT hr.*, a.farm_id
       FROM health_record hr
       JOIN animal a ON hr.animal_id = a.animal_id
       WHERE hr.health_record_id = $1`,
      [id],
    );

    if (existingResult.rows.length === 0) {
      return res.status(404).json({
        message: "Health record not found.",
      });
    }

    const existing = existingResult.rows[0];

    if (
      req.user.role !== "ADMINISTRATOR" &&
      Number(existing.farm_id) !== Number(req.user.farm_id)
    ) {
      return res.status(403).json({
        message: "You cannot update this health record.",
      });
    }

    const {
      animal_id,
      visit_date,
      symptoms,
      diagnosis,
      treatment,
      follow_up_date,
      notes,
    } = req.body;

    const isValidDate = (date) => {
      if (date === null || date === undefined || date === "") return true;

      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    const finalVisitDate =
      visit_date === undefined
        ? existing.visit_date.toISOString?.().slice(0, 10) ||
          String(existing.visit_date).slice(0, 10)
        : visit_date;

    const finalFollowUpDate =
      follow_up_date === undefined
        ? existing.follow_up_date
          ? String(existing.follow_up_date).slice(0, 10)
          : null
        : follow_up_date || null;

    if (!isValidDate(finalVisitDate) || !isValidDate(finalFollowUpDate)) {
      return res.status(400).json({
        message: "Invalid visit date or follow-up date.",
      });
    }

    if (finalFollowUpDate && finalFollowUpDate < finalVisitDate) {
      return res.status(400).json({
        message: "Follow-up date cannot be earlier than the visit date.",
      });
    }

    const finalAnimalId =
      animal_id === undefined ? existing.animal_id : animal_id;

    if (!/^\d+$/.test(String(finalAnimalId))) {
      return res.status(400).json({
        message: "Invalid animal ID.",
      });
    }

    const animalResult = await pool.query(
      `SELECT animal_id, farm_id, status
       FROM animal
       WHERE animal_id = $1`,
      [finalAnimalId],
    );

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    if (Number(animal.farm_id) !== Number(existing.farm_id)) {
      return res.status(400).json({
        message: "The health record cannot be moved to another farm.",
      });
    }

    if (animal.status !== "ACTIVE") {
      return res.status(400).json({
        message: "Health records can only be assigned to active animals.",
      });
    }

    const finalSymptoms =
      symptoms === undefined ? existing.symptoms : symptoms?.trim() || null;

    const finalDiagnosis =
      diagnosis === undefined ? existing.diagnosis : diagnosis?.trim() || null;

    const finalTreatment =
      treatment === undefined ? existing.treatment : treatment?.trim() || null;

    const finalNotes =
      notes === undefined ? existing.notes : notes?.trim() || null;

    const result = await pool.query(
      `UPDATE health_record
       SET animal_id = $1,
           visit_date = $2,
           symptoms = $3,
           diagnosis = $4,
           treatment = $5,
           follow_up_date = $6,
           notes = $7
       WHERE health_record_id = $8
       RETURNING *`,
      [
        finalAnimalId,
        finalVisitDate,
        finalSymptoms,
        finalDiagnosis,
        finalTreatment,
        finalFollowUpDate,
        finalNotes,
        id,
      ],
    );

    const updated = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: existing.farm_id,
      action: "HEALTH_RECORD_UPDATED",
      entity_name: "health_record",
      entity_id: id,
      details: {
        previous: {
          animal_id: existing.animal_id,
          visit_date: existing.visit_date,
          diagnosis: existing.diagnosis,
          treatment: existing.treatment,
        },
        updated: {
          animal_id: updated.animal_id,
          visit_date: updated.visit_date,
          diagnosis: updated.diagnosis,
          treatment: updated.treatment,
        },
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Health record updated successfully.",
      health_record: updated,
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteHealthRecord(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid health record ID.",
      });
    }

    const result = await pool.query(
      `DELETE FROM health_record hr
       USING animal a
       WHERE hr.animal_id = a.animal_id
         AND hr.health_record_id = $1
         AND (
           $2 = 'ADMINISTRATOR'
           OR a.farm_id = $3
         )
       RETURNING
         hr.health_record_id,
         hr.animal_id,
         hr.visit_date,
         hr.diagnosis,
         a.farm_id`,
      [id, req.user.role, req.user.farm_id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Health record not found or access denied.",
      });
    }

    const deleted = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "HEALTH_RECORD_DELETED",
      entity_name: "health_record",
      entity_id: deleted.health_record_id,
      details: {
        animal_id: deleted.animal_id,
        visit_date: deleted.visit_date,
        diagnosis: deleted.diagnosis,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Health record deleted successfully.",
      health_record: deleted,
    });
  } catch (error) {
    next(error);
  }
}
