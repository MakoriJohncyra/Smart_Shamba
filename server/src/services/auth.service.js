import { generateToken } from "../utils/generateToken.js";
import bcrypt from "bcrypt";
import { pool } from "../config/db.js";

const SALT_ROUNDS = 12;

export async function registerUser(userData) {
  const { full_name, email, phone, password } = userData;

  // 1. Check whether the email already exists
  const existingUser = await pool.query(
    'SELECT user_id FROM "user" WHERE email = $1',
    [email.toLowerCase()],
  );

  if (existingUser.rows.length > 0) {
    const error = new Error("Email is already registered");
    error.statusCode = 409;
    throw error;
  }

  // 2. Hash the password
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // 3. Insert the new user into PostgreSQL
  const result = await pool.query(
    `INSERT INTO "user"
      (full_name, email, phone, password_hash, role)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING user_id, full_name, email, phone, role, is_active, created_at`,
    [full_name, email.toLowerCase(), phone || null, passwordHash, "FARM_OWNER"],
  );

  // 4. Return the created user
  return result.rows[0];
}

export async function loginUser(email, password) {
  // 1. Find the user by email
  const result = await pool.query(
    `SELECT user_id, farm_id, full_name, email,
       password_hash, role, is_active, token_version
FROM "user"
WHERE email = $1`,
    [email.toLowerCase()],
  );

  const user = result.rows[0];

  // 2. Check whether the account exists
  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // 3. Check whether the account is active
  if (!user.is_active) {
    const error = new Error("Your account is inactive");
    error.statusCode = 403;
    throw error;
  }

  // 4. Compare the submitted password with the stored hash
  const passwordMatch = await bcrypt.compare(password, user.password_hash);

  if (!passwordMatch) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // 5. Generate JWT
  const token = generateToken(user);

  // 6. Return token and safe user details
  return {
    token,
    user: {
      user_id: user.user_id,
      farm_id: user.farm_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
    },
  };
}

export async function logoutUser(userId) {
  await pool.query(
    `UPDATE "user"
     SET token_version = token_version + 1
     WHERE user_id = $1`,
    [userId],
  );

  return true;
}

export async function changePassword(userId, currentPassword, newPassword) {
  // 1. Retrieve the user's current password hash
  const result = await pool.query(
    `SELECT password_hash
     FROM "user"
     WHERE user_id = $1`,
    [userId],
  );

  if (result.rows.length === 0) {
    const error = new Error("User account not found");
    error.statusCode = 404;
    throw error;
  }

  // 2. Verify the current password
  const passwordMatch = await bcrypt.compare(
    currentPassword,
    result.rows[0].password_hash,
  );

  if (!passwordMatch) {
    const error = new Error("Current password is incorrect");
    error.statusCode = 400;
    throw error;
  }

  // 3. Hash the new password
  const newPasswordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

  // 4. Update password and invalidate existing tokens
  await pool.query(
    `UPDATE "user"
     SET password_hash = $1,
         token_version = token_version + 1
     WHERE user_id = $2`,
    [newPasswordHash, userId],
  );

  return true;
}
