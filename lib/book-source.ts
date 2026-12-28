import { isCblId } from "./cbl";
import { isManualId } from "./manual-books";
import { isOpenLibraryId } from "./open-library";

export type BookSource = "reader" | "open_library" | "cbl" | "google_books";

export function bookSource(id: string): BookSource {
  if (isManualId(id)) return "reader";
  if (isOpenLibraryId(id)) return "open_library";
  if (isCblId(id)) return "cbl";
  return "google_books";
}

export const isGoogleBook = (id: string) => bookSource(id) === "google_books";
