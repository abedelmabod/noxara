import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const XLSX = require("xlsx");

const cwd = process.cwd();
loadEnv(path.join(cwd, ".env.local"));

const args = process.argv.slice(2);
const filePath = args.find((arg) => !arg.startsWith("--"));
const dryRun = args.includes("--dry-run");

if (!filePath) {
  console.error("Usage: npm run cleanup:serials -- ./serials.xlsx");
  console.error("Optional: -- --dry-run");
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

const adminEmail = firstEnvValue(process.env.NEXT_PUBLIC_ADMIN_EMAILS);
const adminPassword = process.env.NEXT_PUBLIC_ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  console.error("NEXT_PUBLIC_ADMIN_EMAILS and NEXT_PUBLIC_ADMIN_PASSWORD are required in .env.local");
  process.exit(1);
}

const fileSerials = filePath ? readSerials(resolvedPath) : [];
if (fileSerials.length) {
  console.log(`Reference file contains ${fileSerials.length.toLocaleString()} serials.`);
}

const { initializeApp } = await import("firebase/app");
const { getAuth, signInWithEmailAndPassword } = await import("firebase/auth");
const { collection, doc, getDocs, getFirestore, writeBatch } = await import("firebase/firestore");

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

console.log(`Signing in as ${adminEmail}...`);
const credential = await signInWithEmailAndPassword(auth, adminEmail, adminPassword);
console.log(`Signed in. UID: ${credential.user.uid}`);

const snapshot = await getDocs(collection(db, "serials"));
const existingWrongIds = snapshot.docs.map((entry) => entry.id).filter(isNumericId);

console.log(`Found ${existingWrongIds.length.toLocaleString()} numeric serial docs in Firestore.`);

for (let index = 0; index < existingWrongIds.length; index += 450) {
  const chunk = existingWrongIds.slice(index, index + 450);
  const batch = writeBatch(db);
  for (const serialId of chunk) {
    batch.delete(doc(db, "serials", serialId));
  }
  await batch.commit();
  console.log(`Deleted ${Math.min(index + chunk.length, existingWrongIds.length).toLocaleString()} / ${existingWrongIds.length.toLocaleString()}`);
}

console.log("Cleanup completed.");

function readSerials(inputPath) {
  const workbook = XLSX.readFile(inputPath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });
  const values = rows.map((row) => row.Serial_Number || row.serial_number || row.SERIAL_NUMBER || row.serial || row.Serial || row.SERIAL || row["سريال"] || Object.values(row)[0]);
  return [...new Set(values.map(normalizeSerial).filter(Boolean))];
}

function normalizeSerial(value) {
  return String(value || "").trim().toUpperCase().replace(/\s+/g, "");
}

function isNumericId(value) {
  return /^\d+$/.test(String(value || ""));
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
