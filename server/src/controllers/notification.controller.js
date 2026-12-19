import { pool } from "../config/db.js";
import { logAudit } from "../services/audit.service.js";
import { sendSms } from "../services/sms.service.js";

export async function getNotifications(req, res, next) {
  try {
    const {
      is_read,
      channel,
      start_date,
      end_date,
      page = 1,
      limit = 20,
    } = req.query;

    const conditions = [];
    const values = [];

    const addCondition = (condition, value) => {
      values.push(value);
      conditions.push(condition.replace("?", `$${values.length}`));
    };

    // Restrict notifications to the authenticated user
    if (req.user.role === "ADMINISTRATOR") {
      // Administrators can view all notifications
    } else {
      addCondition("n.user_id = ?", req.user.user_id);
    }

    // Filter by read status
    if (is_read !== undefined) {
      if (!["true", "false"].includes(is_read)) {
        return res.status(400).json({
          message: "is_read must be true or false.",
        });
      }

      addCondition("n.is_read = ?", is_read === "true");
    }

    // Filter by notification channel
    if (channel !== undefined) {
      const validChannels = ["IN_APP", "SMS", "EMAIL"];

      if (!validChannels.includes(channel)) {
        return res.status(400).json({
          message: "Invalid notification channel.",
        });
      }

      addCondition("n.channel = ?", channel);
    }

    // Validate dates
    const isValidDate = (date) => {
      if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
      }

      const parsed = new Date(`${date}T00:00:00Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date
      );
    };

    if (start_date !== undefined) {
      if (!isValidDate(start_date)) {
        return res.status(400).json({
          message: "Invalid start date.",
        });
      }

      addCondition("n.created_at >= ?::date", start_date);
    }

    if (end_date !== undefined) {
      if (!isValidDate(end_date)) {
        return res.status(400).json({
          message: "Invalid end date.",
        });
      }

      addCondition("n.created_at < (?::date + INTERVAL '1 day')", end_date);
    }

    if (start_date && end_date && start_date > end_date) {
      return res.status(400).json({
        message: "Start date cannot be later than end date.",
      });
    }

    // Validate pagination
    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    if (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      !Number.isInteger(limitNumber) ||
      limitNumber < 1 ||
      limitNumber > 100
    ) {
      return res.status(400).json({
        message: "Page must be positive and limit must be between 1 and 100.",
      });
    }

    const offset = (pageNumber - 1) * limitNumber;

    const whereClause = conditions.length
      ? `WHERE ${conditions.join(" AND ")}`
      : "";

    const countResult = await pool.query(
      `SELECT COUNT(*)::INTEGER AS total
       FROM notification n
       ${whereClause}`,
      values,
    );

    const result = await pool.query(
      `SELECT
         n.notification_id,
         n.user_id,
         n.farm_id,
         n.title,
         n.message,
         n.channel,
         n.is_read,
         n.created_at
       FROM notification n
       ${whereClause}
       ORDER BY n.created_at DESC, n.notification_id DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limitNumber, offset],
    );

    res.status(200).json({
      notifications: result.rows,
      pagination: {
        total: countResult.rows[0].total,
        page: pageNumber,
        limit: limitNumber,
        total_pages: Math.ceil(countResult.rows[0].total / limitNumber),
      },
    });
  } catch (error) {
    next(error);
  }
}
export async function getNotificationById(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid notification ID.",
      });
    }

    const values = [id];

    let query = `
      SELECT
        n.notification_id,
        n.user_id,
        n.farm_id,
        n.title,
        n.message,
        n.channel,
        n.is_read,
        n.created_at
      FROM notification n
      WHERE n.notification_id = $1
    `;

    // Non-administrators can only access their own notifications
    if (req.user.role !== "ADMINISTRATOR") {
      query += " AND n.user_id = $2";
      values.push(req.user.user_id);
    }

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    res.status(200).json({
      notification: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

export async function createNotification(req, res, next) {
  try {
    const { user_id, farm_id, title, message, channel = "IN_APP" } = req.body;
    let recipientPhone = null;
    // Validate title
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 180
    ) {
      return res.status(400).json({
        message: "Title is required and must not exceed 180 characters.",
      });
    }

    // Validate message
    if (typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        message: "Notification message is required.",
      });
    }

    // Validate channel
    const validChannels = ["IN_APP", "SMS", "EMAIL"];

    if (!validChannels.includes(channel)) {
      return res.status(400).json({
        message: "Invalid notification channel.",
      });
    }

    let targetFarmId = farm_id ?? req.user.farm_id ?? null;
    let targetUserId = user_id ?? null;

    // Non-administrators can only notify users within their own farm
    if (req.user.role !== "ADMINISTRATOR") {
      if (!req.user.farm_id) {
        return res.status(403).json({
          message: "You are not assigned to a farm.",
        });
      }

      if (
        farm_id !== undefined &&
        Number(farm_id) !== Number(req.user.farm_id)
      ) {
        return res.status(403).json({
          message: "You cannot create notifications for another farm.",
        });
      }

      targetFarmId = req.user.farm_id;
    }

    // Validate farm ID
    if (targetFarmId !== null) {
      if (!/^\d+$/.test(String(targetFarmId))) {
        return res.status(400).json({
          message: "Invalid farm ID.",
        });
      }

      const farmResult = await pool.query(
        `SELECT farm_id FROM farm WHERE farm_id = $1`,
        [targetFarmId],
      );

      if (farmResult.rows.length === 0) {
        return res.status(404).json({
          message: "Farm not found.",
        });
      }
    }

    // Validate recipient
    if (targetUserId !== null) {
      if (!/^\d+$/.test(String(targetUserId))) {
        return res.status(400).json({
          message: "Invalid user ID.",
        });
      }

      const userResult = await pool.query(
  `SELECT user_id, farm_id, is_active, phone
   FROM "user"
   WHERE user_id = $1`,
  [targetUserId],
);

      if (userResult.rows.length === 0) {
        return res.status(404).json({
          message: "Recipient not found.",
        });
      }

      const recipient = userResult.rows[0];
      recipientPhone = recipient.phone;
      if (!recipient.is_active) {
        return res.status(400).json({
          message: "Cannot notify an inactive user.",
        });
      }
      if (channel === "SMS") {
  if (!targetUserId) {
    return res.status(400).json({
      message: "SMS notifications require a specific recipient user_id.",
    });
  }

  if (!recipientPhone) {
    return res.status(400).json({
      message: "The recipient does not have a registered phone number.",
    });
  }

  if (!/^\+[1-9]\d{7,14}$/.test(recipientPhone)) {
    return res.status(400).json({
      message: "Recipient phone number must use international format, e.g. +254712345678.",
    });
  }
}

      if (
        targetFarmId !== null &&
        Number(recipient.farm_id) !== Number(targetFarmId)
      ) {
        return res.status(400).json({
          message: "Recipient does not belong to the selected farm.",
        });
      }

      if (
        req.user.role !== "ADMINISTRATOR" &&
        Number(recipient.farm_id) !== Number(req.user.farm_id)
      ) {
        return res.status(403).json({
          message: "You cannot notify users outside your farm.",
        });
      }
    }

    const insertResult = await pool.query(
  `INSERT INTO notification (
    user_id,
    farm_id,
    title,
    message,
    channel,
    delivery_status
  )
  VALUES ($1, $2, $3, $4, $5, $6)
  RETURNING *`,
  [
    targetUserId,
    targetFarmId,
    title,
    message,
    channel,
    channel === "SMS" ? "PENDING" : "NOT_REQUIRED",
  ]
);

let notification = insertResult.rows[0];
if (channel === "SMS") {
  try {
    const smsResponse = await sendSms(
      recipientPhone,
      notification.message
    );

    const recipient = smsResponse?.SMSMessageData?.Recipients?.[0];

    if (!recipient || Number(recipient.statusCode) !== 101) {
      throw new Error(
        recipient?.status || "Africa's Talking did not accept the SMS."
      );
    }

    const updateResult = await pool.query(
      `UPDATE notification
       SET delivery_status = 'SENT',
           provider_message_id = $1,
           sent_at = NOW(),
           delivery_error = NULL
       WHERE notification_id = $2
       RETURNING *`,
      [
        recipient.messageId || null,
        notification.notification_id,
      ]
    );

    notification = updateResult.rows[0];
  } catch (smsError) {
    const updateResult = await pool.query(
      `UPDATE notification
       SET delivery_status = 'FAILED',
           delivery_error = $1
       WHERE notification_id = $2
       RETURNING *`,
      [
        smsError.message || "SMS delivery failed.",
        notification.notification_id,
      ]
    );

    notification = updateResult.rows[0];
  }
}
    await logAudit({
      user_id: req.user.user_id,
      farm_id: notification.farm_id,
      action: "NOTIFICATION_CREATED",
      entity_name: "notification",
      entity_id: notification.notification_id,
      details: {
        recipient_user_id: notification.user_id,
        channel: notification.channel,
        title: notification.title,
      },
      ip_address: req.ip,
    });

    res.status(201).json({
      message: "Notification created successfully.",
      notification,
    });
  } catch (error) {
    next(error);
  }
}
export async function markNotificationAsRead(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid notification ID.",
      });
    }

    const values = [id];

    let query = `
      UPDATE notification
      SET is_read = TRUE
      WHERE notification_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      query += " AND user_id = $2";
      values.push(req.user.user_id);
    }

    query += " RETURNING *";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    const notification = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: notification.farm_id,
      action: "NOTIFICATION_MARKED_AS_READ",
      entity_name: "notification",
      entity_id: id,
      details: {
        notification_title: notification.title,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Notification marked as read successfully.",
      notification,
    });
  } catch (error) {
    next(error);
  }
}
export async function markAllNotificationsAsRead(req, res, next) {
  try {
    const { user_id } = req.body;

    const values = [];

    let query = `
      UPDATE notification
      SET is_read = TRUE
      WHERE is_read = FALSE
    `;

    if (req.user.role === "ADMINISTRATOR") {
      if (user_id !== undefined) {
        if (!/^\d+$/.test(String(user_id))) {
          return res.status(400).json({
            message: "Invalid user ID.",
          });
        }

        values.push(user_id);
        query += ` AND user_id = $${values.length}`;
      }
    } else {
      values.push(req.user.user_id);
      query += ` AND user_id = $${values.length}`;
    }

    query += " RETURNING notification_id, user_id, farm_id";

    const result = await pool.query(query, values);

    // Record the operation in the audit log
    if (result.rows.length > 0) {
      await logAudit({
        user_id: req.user.user_id,
        farm_id: req.user.farm_id ?? null,
        action: "ALL_NOTIFICATIONS_MARKED_AS_READ",
        entity_name: "notification",
        details: {
          affected_count: result.rows.length,
          target_user_id: user_id ?? null,
        },
        ip_address: req.ip,
      });
    }

    res.status(200).json({
      message: "Notifications marked as read successfully.",
      updated_count: result.rows.length,
    });
  } catch (error) {
    next(error);
  }
}
export async function getUnreadNotificationCount(req, res, next) {
  try {
    const { user_id } = req.query;

    const values = [];

    let query = `
      SELECT COUNT(*)::INTEGER AS unread_count
      FROM notification
      WHERE is_read = FALSE
    `;

    if (req.user.role === "ADMINISTRATOR") {
      if (user_id !== undefined) {
        if (!/^\d+$/.test(user_id)) {
          return res.status(400).json({
            message: "Invalid user ID.",
          });
        }

        values.push(user_id);
        query += ` AND user_id = $${values.length}`;
      }
    } else {
      values.push(req.user.user_id);
      query += ` AND user_id = $${values.length}`;
    }

    const result = await pool.query(query, values);

    res.status(200).json({
      unread_count: result.rows[0].unread_count,
    });
  } catch (error) {
    next(error);
  }
}
export async function deleteNotification(req, res, next) {
  try {
    const { id } = req.params;

    if (!/^\d+$/.test(id)) {
      return res.status(400).json({
        message: "Invalid notification ID.",
      });
    }

    const values = [id];

    let query = `
      DELETE FROM notification
      WHERE notification_id = $1
    `;

    if (req.user.role !== "ADMINISTRATOR") {
      query += " AND user_id = $2";
      values.push(req.user.user_id);
    }

    query += " RETURNING *";

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: "Notification not found.",
      });
    }

    const deleted = result.rows[0];

    await logAudit({
      user_id: req.user.user_id,
      farm_id: deleted.farm_id,
      action: "NOTIFICATION_DELETED",
      entity_name: "notification",
      entity_id: id,
      details: {
        title: deleted.title,
        channel: deleted.channel,
        recipient_user_id: deleted.user_id,
      },
      ip_address: req.ip,
    });

    res.status(200).json({
      message: "Notification deleted successfully.",
      notification: deleted,
    });
  } catch (error) {
    next(error);
  }
}
