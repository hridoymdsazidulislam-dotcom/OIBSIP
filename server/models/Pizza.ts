import mongoose, { type Document, Schema } from 'mongoose';

export interface IPizza extends Document {
  name: string;
  slug: string;
  category: 'Classic' | 'Signature' | 'Gourmet' | 'Spicy';
  description: string;
  price: number;
  image: string;
  prepTimeMinutes: number;
  isPopular: boolean;
  isAvailable: boolean;
  defaultIngredients: {
    baseName: string;
    sauceName: string;
    cheeseName: string;
    vegetableNames: string[];
  };
  createdAt: Date;
  updatedAt: Date;
}

const pizzaSchema = new Schema<IPizza>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, trim: true },
    category: {
      type: String,
      required: true,
      enum: ['Classic', 'Signature', 'Gourmet', 'Spicy'],
    },
    description: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    image: { type: String, required: true },
    prepTimeMinutes: { type: Number, default: 20 },
    isPopular: { type: Boolean, default: false },
    isAvailable: { type: Boolean, default: true },
    defaultIngredients: {
      baseName: { type: String, required: true },
      sauceName: { type: String, required: true },
      cheeseName: { type: String, required: true },
      vegetableNames: [{ type: String }],
    },
  },
  { timestamps: true }
);

export const PizzaModel = mongoose.models.Pizza || mongoose.model<IPizza>('Pizza', pizzaSchema);
