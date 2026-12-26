"use server";

import { getPile } from "../queries/profile";
import { withUser } from "./result";

export async function loadPile() {
  return withUser((userId) => getPile(userId));
}
