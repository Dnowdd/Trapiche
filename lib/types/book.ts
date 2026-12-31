import type { Theme } from "../themes";

export interface BookPalette {
  bg: string;
  fg: string;
  pub?: string;
}

export interface Book {
  id: string;
  googleId?: string;
  isbn?: string;
  title: string;
  author: string;
  pages: number;
  glyph: string;
  palette: BookPalette;
  coverUrl?: string;
  description?: string;
  rating?: {
    average: number;
    count: number;
  };
}

export interface CatalogBook extends Book {
  isbn: string;
  slug: string;
  themes: Theme[];
}

export interface SearchResult {
  id: string;
  title: string;
  authors: string[];
  year: string | null;
  publisher: string | null;
  coverUrl: string | null;
  editions: number;
}

export interface GoogleBooksVolume {
  id: string;
  volumeInfo: {
    title: string;
    subtitle?: string;
    authors?: string[];
    contributors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    industryIdentifiers?: Array<{ type: string; identifier: string }>;
    pageCount?: number;
    categories?: string[];
    averageRating?: number;
    ratingsCount?: number;
    workEditions?: number;
    olWork?: string;
    olWorkTitle?: string;
    imageLinks?: {
      smallThumbnail?: string;
      thumbnail?: string;
      small?: string;
      medium?: string;
      large?: string;
      extraLarge?: string;
    };
    language?: string;
    dimensions?: {
      height?: string;
      width?: string;
      thickness?: string;
    };
  };
}

export interface GoogleBooksResponse {
  totalItems: number;
  items?: GoogleBooksVolume[];
}
