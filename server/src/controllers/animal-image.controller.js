import { pool } from "../config/db.js";

import {
  uploadImage,
  deleteImage,
} from "../services/cloudinary.service.js";

import { logAudit } from "../services/audit.service.js";

// Upload or replace an animal image
export const uploadAnimalImageController = async (req, res, next) => {
  let uploadedImage;

  try {
    const { id } = req.params;

    if (!/^[1-9]\d*$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please provide an animal image.",
      });
    }

    if (
      req.user.role !== "ADMINISTRATOR" &&
      !req.user.farm_id
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm.",
      });
    }

    // Check animal existence and farm ownership
    const values = [id];

    let query = `
      SELECT animal_id, farm_id, image_public_id
      FROM animal
      WHERE animal_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      values.push(req.user.farm_id);
      query += ` AND farm_id = $2`;
    }

    const animalResult = await pool.query(query, values);

    if (animalResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found.",
      });
    }

    const animal = animalResult.rows[0];

    // Upload new image
    uploadedImage = await uploadImage(req.file);

    // Update database
    await pool.query(
      `
      UPDATE animal
      SET image_url = $1,
          image_public_id = $2
      WHERE animal_id = $3
      `,
      [
        uploadedImage.image_url,
        uploadedImage.public_id,
        id,
      ]
    );

    // Delete previous image after successful database update
    if (animal.image_public_id) {
      try {
        await deleteImage(animal.image_public_id);
      } catch (error) {
        console.error("Previous image deletion failed:", error.message);
      }
    }

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "ANIMAL_IMAGE_UPLOADED",
      entity_name: "animal",
      entity_id: id,
      ip_address: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: "Animal image uploaded successfully.",
      data: {
        animal_id: id,
        image_url: uploadedImage.image_url,
        image_public_id: uploadedImage.public_id,
      },
    });
  } catch (error) {
    // Clean up newly uploaded image if database operation fails
    if (uploadedImage?.public_id) {
      try {
        await deleteImage(uploadedImage.public_id);
      } catch (cleanupError) {
        console.error("Image cleanup failed:", cleanupError.message);
      }
    }

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
};

// Delete an animal image
export const deleteAnimalImageController = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!/^[1-9]\d*$/.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid animal ID.",
      });
    }

    if (
      req.user.role !== "ADMINISTRATOR" &&
      !req.user.farm_id
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not assigned to a farm.",
      });
    }

    const values = [id];

    let query = `
      SELECT animal_id, farm_id, image_public_id
      FROM animal
      WHERE animal_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      values.push(req.user.farm_id);
      query += ` AND farm_id = $2`;
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Animal not found.",
      });
    }

    const animal = result.rows[0];

    if (!animal.image_public_id) {
      return res.status(404).json({
        success: false,
        message: "This animal has no uploaded image.",
      });
    }

    await pool.query(
      `
      UPDATE animal
      SET image_url = NULL,
          image_public_id = NULL
      WHERE animal_id = $1
      `,
      [id]
    );

    await deleteImage(animal.image_public_id);

    await logAudit({
      user_id: req.user.user_id,
      farm_id: animal.farm_id,
      action: "ANIMAL_IMAGE_DELETED",
      entity_name: "animal",
      entity_id: id,
      ip_address: req.ip,
    });

    return res.status(200).json({
      success: true,
      message: "Animal image deleted successfully.",
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
};
