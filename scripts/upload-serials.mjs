import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const cwd = process.cwd();
loadEnv(path.join(cwd, ".env.local"));

const args = process.argv.slice(2);
const filePath = args.find((arg) => !arg.startsWith("--"));
const dryRun = process.argv.includes("--dry-run");
const batchArg = process.argv.find((arg) => arg.startsWith("--batch-size="));
const batchSize = Math.min(450, Math.max(1, Number(batchArg?.split("=")[1] || 450)));

if (!filePath) {
  console.error("Usage: npm run upload:serials -- ./serials.xlsx");
  console.error("Optional: -- --dry-run --batch-size=450");
  process.exit(1);
}

const resolvedPath = path.resolve(cwd, filePath);
if (!fs.existsSync(resolvedPath)) {
  console.error(`File not found: ${resolvedPath}`);
  process.exit(1);
}

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const missing = Object.entries(firebaseConfig)
  .filter(([, value]) => !value)
  .map(([key]) => key);

if (missing.length) {
  console.error(`Missing Firebase env values: ${missing.join(", ")}`);
  process.exit(1);
}

const adminEmail = firstEnvValue(process.env.NEXT_PUBLIC_ADMIN_EMAILS);
const adminPassword = process.env.NEXT_PUBLIC_ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  console.error("NEXT_PUBLIC_ADMIN_EMAILS and NEXT_PUBLIC_ADMIN_PASSWORD are required in .env.local");
  process.exit(1);
}

const serials = readSerials(resolvedPath);
if (!serials.length) {
  console.error("No serials found. Use a column named Serial_Number, serial, Serial, سريال, or put serials in the first column.");
  process.exit(1);
}

console.log(`Loaded ${serials.length.toLocaleString()} unique serials from ${path.basename(resolvedPath)}.`);

if (dryRun) {
  console.log("Dry run only. First 10 serials:");
  console.log(serials.slice(0, 10).join("\n"));
  process.exit(0);
}

const { initializeApp } = await import("firebase/app");
const { getAuth, signInWithEmailAndPassword } = await import("firebase/auth");
const { doc, getFirestore, serverTimestamp, writeBatch } = await import("firebase/firestore");

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

console.log(`Signing in as ${adminEmail}...`);
const credential = await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
console.log(`Signed in. UID: ${credential.user.uid}`);

let uploaded = 0;
for (let index = 0; index < serials.length; index += batchSize) {
  const chunk = serials.slice(index, index + batchSize);
  const batch = writeBatch(db);

  for (const serial of chunk) {
    const ref = doc(db, "serials", serial);
    batch.set(
      ref,
      {
        serial,
        status: "available",
        source: path.basename(resolvedPath),
        uploadedBy: credential.user.email,
        uploadedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  await batch.commit();
  uploaded += chunk.length;
  console.log(`Uploaded ${uploaded.toLocaleString()} / ${serials.length.toLocaleString()}`);
}

console.log("Done. Serials uploaded successfully.");

function readSerials(inputPath) {
  const workbook = XLSX.readFile(inputPath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  const values = rows.length
    ? rows.map((row) => row.Serial_Number || row.serial_number || row.SERIAL_NUMBER || row.serial || row.Serial || row.SERIAL || row["سريال"] || Object.values(row)[0])
    : XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" }).map((row) => row[0]);

  return [...new Set(values.map(normalizeSerial).filter(Boolean))];
}

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

function firstEnvValue(value) {
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)[0];
}

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) continue;

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();
    process.env[key] = value.replace(/^["']|["']$/g, "");
  }
}
