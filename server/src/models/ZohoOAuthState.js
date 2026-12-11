import mongoose from 'mongoose';

const zohoOAuthStateSchema = new mongoose.Schema({
  state: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  initiatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  redirectUri: {
    type: String,
    required: true,
    trim: true,
  },
  returnUrl: {
    type: String,
    required: true,
    trim: true,
  },
  accountsUrl: {
    type: String,
    required: true,
    trim: true,
    default: 'https://accounts.zoho.in',
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 600,
  },
});

const ZohoOAuthState = mongoose.model('ZohoOAuthState', zohoOAuthStateSchema);

export default ZohoOAuthState;
