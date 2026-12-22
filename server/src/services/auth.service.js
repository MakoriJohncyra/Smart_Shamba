import { generateToken } from "../utils/generateToken.js";
import bcrypt from "bcrypt";
import { pool } from "../config/db.js";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";

const SALT_ROUNDS = 12;
const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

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
export async function googleLogin(idToken) {
  // 1. Verify Google ID token
  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();

  if (!payload || !payload.sub || !payload.email || !payload.email_verified) {
    const error = new Error("Invalid or unverified Google account.");
    error.statusCode = 401;
    throw error;
  }

  const googleId = payload.sub;
  const email = payload.email.toLowerCase();
  const fullName = payload.name || email.split("@")[0];

  // 2. Find account using Google ID
  let result = await pool.query(
    `SELECT user_id, farm_id, full_name, email,
            role, is_active, token_version
     FROM "user"
     WHERE google_id = $1`,
    [googleId],
  );

  let user = result.rows[0];

  // 3. If Google ID is not registered, check email
  if (!user) {
    const existingAccount = await pool.query(
      `SELECT user_id
       FROM "user"
       WHERE email = $1`,
      [email],
    );

    if (existingAccount.rows.length > 0) {
      const error = new Error(
        "An account with this email already exists. Sign in using your password first.",
      );
      error.statusCode = 409;
      throw error;
    }

    // 4. Create new Google account
    const randomPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(randomPassword, SALT_ROUNDS);

    result = await pool.query(
      `INSERT INTO "user"
        (full_name, email, password_hash, role, google_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING user_id, farm_id, full_name, email,
                 role, is_active, token_version`,
      [fullName, email, passwordHash, "FARM_OWNER", googleId],
    );

    user = result.rows[0];
  }

  // 5. Reject inactive accounts
  if (!user.is_active) {
    const error = new Error("Your account is inactive.");
    error.statusCode = 403;
    throw error;
  }

  // 6. Generate existing Smart Shamba JWT
  const token = generateToken(user);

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

// Update the authenticated user's own profile.
export async function updateUserProfile(userId, profileData) {
  const { full_name, email, phone } = profileData;
  const normalizedEmail = email.trim().toLowerCase();

  // Check whether another account already uses this email.
  const existingUser = await pool.query(
    `SELECT user_id
     FROM "user"
     WHERE email = $1 AND user_id <> $2`,
    [normalizedEmail, userId],
  );

  if (existingUser.rows.length > 0) {
    const error = new Error("This email address is already registered.");
    error.statusCode = 409;
    throw error;
  }

  try {
    const result = await pool.query(
      `UPDATE "user"
       SET
         full_name = $1,
         email = $2,
         phone = $3
       WHERE user_id = $4
       RETURNING
         user_id,
         farm_id,
         full_name,
         email,
         phone,
         role,
         is_active,
         created_at`,
      [full_name.trim(), normalizedEmail, phone || null, userId],
    );

    if (result.rows.length === 0) {
      const error = new Error("User account not found.");
      error.statusCode = 404;
      throw error;
    }

    return result.rows[0];
  } catch (error) {
    if (error.code === "23505") {
      const duplicateError = new Error(
        "This email address is already registered.",
      );
      duplicateError.statusCode = 409;
      throw duplicateError;
    }

    throw error;
  }
}
