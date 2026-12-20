import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { logAudit } from "./audit.service.js";
import { sendStaffInvitationEmail } from "./email.service.js";

const SALT_ROUNDS = 12;
const INVITATION_LIFETIME_MS = 48 * 60 * 60 * 1000;

const STAFF_ROLES = new Set([
  "FARM_MANAGER",
  "FARM_WORKER",
  "VET_OFFICER",
]);

function createError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function validateStaffRole(role) {
  if (!STAFF_ROLES.has(role)) {
    throw createError(
      400,
      "Role must be FARM_MANAGER, FARM_WORKER, or VET_OFFICER.",
    );
  }
}

function resolveFarmId(actor, requestedFarmId) {
  if (actor.role === "ADMINISTRATOR") {
    if (!/^\d+$/.test(String(requestedFarmId || ""))) {
      throw createError(
        400,
        "Administrators must provide a valid farm_id.",
      );
    }

    return Number(requestedFarmId);
  }

  if (!actor.farm_id) {
    throw createError(403, "You are not assigned to a farm.");
  }

  return actor.farm_id;
}

async function getTargetStaff(client, farmId, userId) {
  if (!/^\d+$/.test(String(userId))) {
    throw createError(400, "Invalid staff member ID.");
  }

  const result = await client.query(
    `SELECT
       user_id,
       farm_id,
       full_name,
       email,
       phone,
       role,
       is_active,
       created_at
     FROM "user"
     WHERE user_id = $1
       AND farm_id = $2`,
    [userId, farmId],
  );

  const staff = result.rows[0];

  if (!staff) {
    throw createError(404, "Staff member not found in this farm.");
  }

  if (
    staff.role === "FARM_OWNER" ||
    staff.role === "ADMINISTRATOR"
  ) {
    throw createError(
      400,
      "This account cannot be managed through staff administration.",
    );
  }

  return staff;
}

async function deliverInvitation(user, farmId, rawToken) {
  const farmResult = await pool.query(
    `SELECT farm_name
     FROM farm
     WHERE farm_id = $1`,
    [farmId],
  );

  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "");

  const invitationUrl =
    `${frontendUrl}/accept-invitation` +
    `?token=${encodeURIComponent(rawToken)}`;

  await sendStaffInvitationEmail({
    to: user.email,
    fullName: user.full_name,
    farmName: farmResult.rows[0].farm_name,
    role: user.role,
    invitationUrl,
  });
}

export async function listStaff(actor, requestedFarmId) {
  const farmId = resolveFarmId(actor, requestedFarmId);

  const result = await pool.query(
    `SELECT
       u.user_id,
       u.full_name,
       u.email,
       u.phone,
       u.role,
       u.is_active,
       u.created_at,
       i.invitation_id,
       i.expires_at AS invitation_expires_at,
       CASE
         WHEN i.invitation_id IS NOT NULL THEN 'INVITED'
         WHEN u.is_active THEN 'ACTIVE'
         ELSE 'DEACTIVATED'
       END AS status
     FROM "user" u
     LEFT JOIN staff_invitation i ON i.user_id = u.user_id
     WHERE u.farm_id = $1
     ORDER BY
       CASE WHEN u.role = 'FARM_OWNER' THEN 0 ELSE 1 END,
       u.full_name`,
    [farmId],
  );

  return result.rows;
}

export async function inviteStaff(
  actor,
  data,
  ipAddress,
  auditAction = "STAFF_INVITED",
) {
  const {
    full_name,
    email,
    phone,
    role,
  } = data;

  validateStaffRole(role);

  const farmId = resolveFarmId(actor, data.farm_id);
  const normalizedEmail = email.toLowerCase();
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + INVITATION_LIFETIME_MS,
  );

  const client = await pool.connect();
  let invitedUser;

  try {
    await client.query("BEGIN");

    const existingResult = await client.query(
      `SELECT user_id, farm_id, is_active
       FROM "user"
       WHERE email = $1
       FOR UPDATE`,
      [normalizedEmail],
    );

    const existingUser = existingResult.rows[0];

    if (existingUser?.is_active) {
      throw createError(
        409,
        "An active account already exists for this email.",
      );
    }

    if (existingUser) {
      const invitationResult = await client.query(
        `SELECT invitation_id, farm_id
         FROM staff_invitation
         WHERE user_id = $1`,
        [existingUser.user_id],
      );

      const invitation = invitationResult.rows[0];

      if (!invitation || invitation.farm_id !== farmId) {
        throw createError(
          409,
          "This inactive account cannot be invited through a new staff invitation.",
        );
      }

      const updateResult = await client.query(
        `UPDATE "user"
         SET full_name = $1,
             phone = $2,
             role = $3,
             farm_id = $4
         WHERE user_id = $5
         RETURNING user_id, full_name, email, role`,
        [
          full_name,
          phone || null,
          role,
          farmId,
          existingUser.user_id,
        ],
      );

      invitedUser = updateResult.rows[0];
    } else {
      const randomPassword = crypto.randomBytes(32).toString("hex");
      const passwordHash = await bcrypt.hash(
        randomPassword,
        SALT_ROUNDS,
      );

      const insertResult = await client.query(
        `INSERT INTO "user" (
          farm_id,
          full_name,
          email,
          phone,
          password_hash,
          role,
          is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, FALSE)
        RETURNING user_id, full_name, email, role`,
        [
          farmId,
          full_name,
          normalizedEmail,
          phone || null,
          passwordHash,
          role,
        ],
      );

      invitedUser = insertResult.rows[0];
    }

    await client.query(
      `DELETE FROM staff_invitation
       WHERE user_id = $1`,
      [invitedUser.user_id],
    );

    await client.query(
      `INSERT INTO staff_invitation (
        user_id,
        farm_id,
        token_hash,
        expires_at,
        created_by
      )
      VALUES ($1, $2, $3, $4, $5)`,
      [
        invitedUser.user_id,
        farmId,
        tokenHash,
        expiresAt,
        actor.user_id,
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  let emailSent = true;

  try {
    await deliverInvitation(invitedUser, farmId, rawToken);
  } catch (error) {
    emailSent = false;
    console.error(
      "Staff invitation email could not be delivered:",
      error.message,
    );
  }

  await logAudit({
    user_id: actor.user_id,
    farm_id: farmId,
    action: auditAction,
    entity_name: "user",
    entity_id: invitedUser.user_id,
    details: {
      email: invitedUser.email,
      role: invitedUser.role,
      email_sent: emailSent,
    },
    ip_address: ipAddress,
  });

  return {
    staff: invitedUser,
    emailSent,
  };
}

export async function resendStaffInvitation(
  actor,
  userId,
  requestedFarmId,
  ipAddress,
) {
  const farmId = resolveFarmId(actor, requestedFarmId);
  const staff = await getTargetStaff(pool, farmId, userId);

  const invitation = await pool.query(
    `SELECT invitation_id
     FROM staff_invitation
     WHERE user_id = $1`,
    [staff.user_id],
  );

  if (!invitation.rows[0]) {
    throw createError(
      409,
      "This staff member does not have a pending invitation.",
    );
  }

  return inviteStaff(
    actor,
    {
      full_name: staff.full_name,
      email: staff.email,
      phone: staff.phone,
      role: staff.role,
      farm_id: requestedFarmId,
    },
    ipAddress,
    "STAFF_INVITATION_RESENT",
  );
}

export async function cancelStaffInvitation(
  actor,
  userId,
  requestedFarmId,
  ipAddress,
) {
  const farmId = resolveFarmId(actor, requestedFarmId);
  const staff = await getTargetStaff(pool, farmId, userId);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const deleted = await client.query(
      `DELETE FROM staff_invitation
       WHERE user_id = $1
       RETURNING invitation_id`,
      [staff.user_id],
    );

    if (!deleted.rows[0]) {
      throw createError(
        404,
        "No pending invitation exists for this staff member.",
      );
    }

    // Invited accounts have not yet been activated or used operationally.
    await client.query(
      `DELETE FROM "user"
       WHERE user_id = $1
         AND is_active = FALSE`,
      [staff.user_id],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await logAudit({
    user_id: actor.user_id,
    farm_id: farmId,
    action: "STAFF_INVITATION_CANCELLED",
    entity_name: "user",
    entity_id: staff.user_id,
    details: { email: staff.email },
    ip_address: ipAddress,
  });
}

export async function changeStaffRole(
  actor,
  userId,
  newRole,
  requestedFarmId,
  ipAddress,
) {
  validateStaffRole(newRole);

  const farmId = resolveFarmId(actor, requestedFarmId);
  const staff = await getTargetStaff(pool, farmId, userId);

  if (staff.user_id === actor.user_id) {
    throw createError(400, "You cannot change your own role here.");
  }

  const result = await pool.query(
    `UPDATE "user"
     SET role = $1,
         token_version = token_version + 1
     WHERE user_id = $2
     RETURNING user_id, full_name, email, role, is_active`,
    [newRole, staff.user_id],
  );

  await logAudit({
    user_id: actor.user_id,
    farm_id: farmId,
    action: "STAFF_ROLE_CHANGED",
    entity_name: "user",
    entity_id: staff.user_id,
    details: {
      previous_role: staff.role,
      new_role: newRole,
    },
    ip_address: ipAddress,
  });

  return result.rows[0];
}

export async function updateStaffStatus(
  actor,
  userId,
  isActive,
  requestedFarmId,
  ipAddress,
) {
  if (typeof isActive !== "boolean") {
    throw createError(400, "is_active must be true or false.");
  }

  const farmId = resolveFarmId(actor, requestedFarmId);
  const staff = await getTargetStaff(pool, farmId, userId);

  if (staff.user_id === actor.user_id) {
    throw createError(
      400,
      "You cannot change your own account status here.",
    );
  }

  const invitation = await pool.query(
    `SELECT invitation_id
     FROM staff_invitation
     WHERE user_id = $1`,
    [staff.user_id],
  );

  if (invitation.rows[0]) {
    throw createError(
      400,
      "A pending invitation must be accepted or cancelled first.",
    );
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      `UPDATE "user"
       SET is_active = $1,
           token_version = token_version + 1
       WHERE user_id = $2`,
      [isActive, staff.user_id],
    );

    if (!isActive) {
      await client.query(
        `DELETE FROM password_reset_token
         WHERE user_id = $1`,
        [staff.user_id],
      );
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await logAudit({
    user_id: actor.user_id,
    farm_id: farmId,
    action: isActive
      ? "STAFF_REACTIVATED"
      : "STAFF_DEACTIVATED",
    entity_name: "user",
    entity_id: staff.user_id,
    details: { previous_status: staff.is_active },
    ip_address: ipAddress,
  });

  return {
    ...staff,
    is_active: isActive,
  };
}

export async function acceptStaffInvitation(
  token,
  password,
  ipAddress,
) {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw createError(
      400,
      "This invitation is invalid, expired, or has already been used.",
    );
  }

  const tokenHash = hashToken(token);
  const client = await pool.connect();
  let acceptedUser;

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT
         i.invitation_id,
         i.user_id,
         u.farm_id,
         u.email,
         u.role
       FROM staff_invitation i
       JOIN "user" u ON u.user_id = i.user_id
       WHERE i.token_hash = $1
         AND i.expires_at > NOW()
         AND u.is_active = FALSE
       FOR UPDATE OF i`,
      [tokenHash],
    );

    const invitation = result.rows[0];

    if (!invitation) {
      throw createError(
        400,
        "This invitation is invalid, expired, or has already been used.",
      );
    }

    const passwordHash = await bcrypt.hash(
      password,
      SALT_ROUNDS,
    );

    const updated = await client.query(
      `UPDATE "user"
       SET password_hash = $1,
           is_active = TRUE,
           token_version = token_version + 1
       WHERE user_id = $2
       RETURNING user_id, farm_id, email, role`,
      [passwordHash, invitation.user_id],
    );

    acceptedUser = updated.rows[0];

    await client.query(
      `DELETE FROM staff_invitation
       WHERE invitation_id = $1`,
      [invitation.invitation_id],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  await logAudit({
    user_id: acceptedUser.user_id,
    farm_id: acceptedUser.farm_id,
    action: "STAFF_INVITATION_ACCEPTED",
    entity_name: "user",
    entity_id: acceptedUser.user_id,
    details: { role: acceptedUser.role },
    ip_address: ipAddress,
  });

  return acceptedUser;
}