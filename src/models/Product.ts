export interface IProduct {
  id: string;
  _id?: string;
  title: string;
  slug: string;
  description: string;
  features: string[];
  price: number;
  currency: string;
  badge?: string | null;
  category: string;
  imageUrl?: string | null;
  inStock: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}
