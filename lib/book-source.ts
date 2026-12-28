import { isCblId } from "./cbl";
import { isIsbndbId } from "./isbndb";
import { isManualId } from "./manual-books";
import { isOpenLibraryId } from "./open-library";

export type BookSource =
  "reader" | "open_library" | "isbndb" | "cbl" | "google_books";

export function bookSource(id: string): BookSource {
  if (isManualId(id)) return "reader";
  if (isOpenLibraryId(id)) return "open_library";
  if (isIsbndbId(id)) return "isbndb";
  if (isCblId(id)) return "cbl";
  return "google_books";
}

export const isGoogleBook = (id: string) => bookSource(id) === "google_books";
