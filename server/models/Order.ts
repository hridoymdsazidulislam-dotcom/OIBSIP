import mongoose, { type Document, Schema } from 'mongoose';

export type OrderStatus =
  | 'Order Received'
  | 'In Kitchen'
  | 'Sent to Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Failed';

export interface IOrderItem {
  type: 'preset' | 'custom';
  pizzaId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  customization?: {
    baseId: string;
    baseName: string;
    sauceId: string;
    sauceName: string;
    cheeseId: string;
    cheeseName: string;
    vegetableIds: string[];
    vegetableNames: string[];
  };
}

export interface IOrder extends Document {
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  notes?: string;
  items: IOrderItem[];
  subtotal: number;
  tax: number;
  deliveryFee: number;
  totalAmount: number;
  status: OrderStatus;
  statusHistory: {
    status: OrderStatus;
    timestamp: Date;
    note: string;
  }[];
  payment: {
    method: 'razorpay_test';
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    status: 'paid' | 'completed' | 'confirmed' | 'pending' | 'failed';
    verifiedAt: Date | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    customerName: { type: String, required: true },
    customerEmail: { type: String, required: true },
    customerPhone: { type: String, required: true },
    deliveryAddress: { type: String, required: true },
    notes: { type: String, default: '' },
    items: [
      {
        type: { type: String, enum: ['preset', 'custom'], required: true },
        pizzaId: { type: String },
        name: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        unitPrice: { type: Number, required: true, min: 0 },
        lineTotal: { type: Number, required: true, min: 0 },
        customization: {
          baseId: String,
          baseName: String,
          sauceId: String,
          sauceName: String,
          cheeseId: String,
          cheeseName: String,
          vegetableIds: [String],
          vegetableNames: [String],
        },
      },
    ],
    subtotal: { type: Number, required: true },
    tax: { type: Number, required: true },
    deliveryFee: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    status: {
      type: String,
      enum: ['Order Received', 'In Kitchen', 'Sent to Delivery', 'Delivered', 'Cancelled', 'Failed'],
      default: 'Order Received',
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
    payment: {
      method: { type: String, default: 'razorpay_test' },
      razorpayOrderId: { type: String, required: true, unique: true },
      razorpayPaymentId: { type: String, default: '' },
      razorpaySignature: { type: String, default: '' },
      status: {
        type: String,
        enum: ['paid', 'completed', 'confirmed', 'pending', 'failed'],
        default: 'paid',
      },
      verifiedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

orderSchema.index({ 'payment.razorpayPaymentId': 1 });
orderSchema.index({ 'items.pizzaId': 1, 'payment.status': 1, createdAt: -1 });

export const OrderModel = mongoose.models.Order || mongoose.model<IOrder>('Order', orderSchema);
