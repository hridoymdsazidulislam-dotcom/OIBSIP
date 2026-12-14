import mongoose, { type Document, Schema } from 'mongoose';

export type InventoryCategory = 'base' | 'sauce' | 'cheese' | 'vegetable';

export interface IInventoryItem extends Document {
  name: string;
  category: InventoryCategory;
  description: string;
  price: number;
  stock: number;
  unit: string;
  threshold: number;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const inventorySchema = new Schema<IInventoryItem>(
  {
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['base', 'sauce', 'cheese', 'vegetable'],
    },
    description: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'units' },
    threshold: { type: Number, default: 20, min: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const InventoryModel =
  mongoose.models.Inventory || mongoose.model<IInventoryItem>('Inventory', inventorySchema);
