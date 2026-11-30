
import { createClient } from "@supabase/supabase-js";
import { randomBytes, scryptSync } from "node:crypto";

const email = "cleaningpurespace26@gmail.com";
const fullName = "Sara";

async function main() {
  const password = process.env.OFFICE_CLEANING_ADMIN_INITIAL_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error("Password must contain at least 8 characters.");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !supabaseSecret) {
    throw new Error("Supabase environment variables are missing.");
  }

  const supabase = createClient(supabaseUrl, supabaseSecret, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const { data: existing, error: lookupError } = await supabase
    .from("office_cleaning_admins")
    .select("id")
    .ilike("email", email)
    .maybeSingle();

  if (lookupError) throw lookupError;

  if (existing) {
    throw new Error(
      "An administrator with this email already exists. No changes were made."
    );
  }

  const salt = randomBytes(16).toString("hex");
  const passwordHash = scryptSync(password, salt, 64).toString("hex");
  const storedHash = `scrypt:${salt}:${passwordHash}`;

  const { data, error } = await supabase
    .from("office_cleaning_admins")
    .insert({
      full_name: fullName,
      email,
      password_hash: storedHash,
      role: "admin",
      is_active: true,
    })
    .select("id, full_name, email, role")
    .single();

  if (error) throw error;

  console.log("Office Cleaning administrator created successfully.");
  console.log(`Name: ${data.full_name}`);
  console.log(`Email: ${data.email}`);
  console.log(`Role: ${data.role}`);
}

main().catch((error) => {
  console.error("Administrator creation failed:", error.message);
  process.exitCode = 1;
});
