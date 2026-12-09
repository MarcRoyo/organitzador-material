export type CatalogProduct = {
  name: string;
  reference: string;
  image: string;
};

export type CatalogSection = {
  slug: string;
  label: string;
  parent?: string;
  products?: CatalogProduct[];
};

export function productImage(image: string) {
  return `/assets/img/${encodeURIComponent(image)}`;
}
