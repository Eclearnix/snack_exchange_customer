import mongoose from 'mongoose';

const heatmapOrderSnapshotSchema = new mongoose.Schema(
  {
    sourceOrderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    createdAt: {
      type: Date,
      required: true,
      index: true,
    },
    totalAmount: {
      type: Number,
      required: true,
      default: 0,
    },
    orderStatus: {
      type: String,
      default: 'completed',
    },
  },
  { timestamps: false }
);

const HeatmapOrderSnapshot = mongoose.model('HeatmapOrderSnapshot', heatmapOrderSnapshotSchema);

export default HeatmapOrderSnapshot;
