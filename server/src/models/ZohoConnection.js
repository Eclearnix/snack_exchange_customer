import mongoose from 'mongoose';

const zohoOrganizationSchema = new mongoose.Schema(
  {
    organizationId: { type: String, required: true, trim: true },
    name: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    currencyCode: { type: String, trim: true, default: 'INR' },
    timeZone: { type: String, trim: true, default: 'Asia/Kolkata' },
    isDefaultOrg: { type: Boolean, default: false },
  },
  { _id: false }
);

const zohoConnectionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    status: {
      type: String,
      enum: ['disconnected', 'connected', 'error'],
      default: 'disconnected',
      index: true,
    },
    dataCenter: {
      type: String,
      trim: true,
      default: 'in',
    },
    accountsUrl: {
      type: String,
      trim: true,
      default: 'https://accounts.zoho.in',
    },
    apiDomain: {
      type: String,
      trim: true,
      default: '',
    },
    apiBaseUrl: {
      type: String,
      trim: true,
      default: '',
    },
    scopes: {
      type: [String],
      default: [],
    },
    accessTokenEncrypted: {
      type: String,
      default: '',
      select: false,
    },
    refreshTokenEncrypted: {
      type: String,
      default: '',
      select: false,
    },
    tokenExpiresAt: {
      type: Date,
      default: null,
    },
    organizationId: {
      type: String,
      trim: true,
      default: '',
    },
    organizationName: {
      type: String,
      trim: true,
      default: '',
    },
    currencyCode: {
      type: String,
      trim: true,
      default: 'INR',
    },
    timeZone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    organizations: {
      type: [zohoOrganizationSchema],
      default: [],
    },
    connectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    connectedAt: {
      type: Date,
      default: null,
    },
    disconnectedAt: {
      type: Date,
      default: null,
    },
    lastTokenRefreshAt: {
      type: Date,
      default: null,
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    lastSyncAt: {
      type: Date,
      default: null,
    },
    lastInventorySyncAt: {
      type: Date,
      default: null,
    },
    autoSyncEnabled: {
      type: Boolean,
      default: false,
    },
    autoSyncIntervalMinutes: {
      type: Number,
      default: 5,
      min: 1,
      max: 1440,
    },
    lastError: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.accessTokenEncrypted;
        delete ret.refreshTokenEncrypted;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const ZohoConnection = mongoose.model('ZohoConnection', zohoConnectionSchema);

export default ZohoConnection;
