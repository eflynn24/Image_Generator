import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const python = process.platform === "win32"
  ? resolve(projectRoot, ".venv", "Scripts", "python.exe")
  : resolve(projectRoot, ".venv", "bin", "python");

if (!existsSync(python)) {
  console.error("Python environment not found. Run the platform setup script first.");
  process.exit(1);
}

const server = spawn(
  python,
  ["-m", "uvicorn", "inference.server:app", "--host", "127.0.0.1", "--port", "8765"],
  { cwd: projectRoot, stdio: "inherit" },
);

server.on("error", (error) => {
  console.error(`Could not start the local image service: ${error.message}`);
  process.exitCode = 1;
});

server.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
