export const CATALOG_LIFE = {
  stale: 300,
  revalidate: 43_200,
  expire: 86_400,
};

export const RETRY_LIFE = { stale: 60, revalidate: 300, expire: 3_600 };

export const PAGE_LIFE = { stale: 300, revalidate: 86_400, expire: 604_800 };
