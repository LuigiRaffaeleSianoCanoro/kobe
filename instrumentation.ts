import { validateProductionEnv } from "@/lib/env-security";

export async function register() {
  validateProductionEnv();
}