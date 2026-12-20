import crypto from "node:crypto";
import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { sendPasswordResetEmail } from "./email.service.js";

const SALT_ROUNDS = 12;
const RESET_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function invalidResetError() {
  const error = new Error(
    "This password reset link is invalid, expired, or has already been used.",
  );
  error.statusCode = 400;
  return error;
}

export async function requestPasswordReset(email) {
  const normalizedEmail = email.toLowerCase();

  const result = await pool.query(
    `SELECT user_id, full_name, email
     FROM "user"
     WHERE email = $1
       AND is_active = TRUE`,
    [normalizedEmail],
  );

  const user = result.rows[0];

  // Do not reveal whether the email is registered.
  if (!user) {
    return;
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + RESET_TOKEN_LIFETIME_MS,
  );

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Only one active reset token is allowed per user.
    await client.query(
      `DELETE FROM password_reset_token
       WHERE user_id = $1`,
      [user.user_id],
    );

    await client.query(
      `INSERT INTO password_reset_token (
        user_id,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3)`,
      [user.user_id, tokenHash, expiresAt],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const frontendUrl = (
    process.env.FRONTEND_URL || "http://localhost:5173"
  ).replace(/\/+$/, "");

  const resetUrl =
    `${frontendUrl}/reset-password` +
    `?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      resetUrl,
    });
  } catch (error) {
    // Log delivery failures without exposing account existence to the caller.
    console.error(
      "Password reset email could not be delivered:",
      error.message,
    );
  }
}

export async function resetPasswordWithToken(token, newPassword) {
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw invalidResetError();
  }

  const tokenHash = hashToken(token);
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const result = await client.query(
      `SELECT pr.user_id
       FROM password_reset_token pr
       JOIN "user" u ON u.user_id = pr.user_id
       WHERE pr.token_hash = $1
         AND pr.expires_at > NOW()
         AND u.is_active = TRUE
       FOR UPDATE OF pr`,
      [tokenHash],
    );

    const resetRecord = result.rows[0];

    if (!resetRecord) {
      throw invalidResetError();
    }

    const newPasswordHash = await bcrypt.hash(
      newPassword,
      SALT_ROUNDS,
    );

    await client.query(
      `UPDATE "user"
       SET password_hash = $1,
           token_version = token_version + 1
       WHERE user_id = $2`,
      [newPasswordHash, resetRecord.user_id],
    );

    // Deleting the token makes the reset link single-use.
    await client.query(
      `DELETE FROM password_reset_token
       WHERE user_id = $1`,
      [resetRecord.user_id],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}