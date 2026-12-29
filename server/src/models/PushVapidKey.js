import mongoose from 'mongoose';

const pushVapidKeySchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: 'default',
      unique: true,
    },
    publicKey: {
      type: String,
      required: true,
    },
    privateKey: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

const PushVapidKey = mongoose.model('PushVapidKey', pushVapidKeySchema);

export default PushVapidKey;
