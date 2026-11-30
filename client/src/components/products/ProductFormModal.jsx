import { useEffect, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';

const PRESET_IMAGES = [
  { label: 'Mango SVG', value: '/images/mango.svg' },
  { label: 'Orange SVG', value: '/images/orange.svg' },
  { label: 'Grapes SVG', value: '/images/grapes.svg' },
  { label: 'Pineapple SVG', value: '/images/pineapple.svg' },
];

const DEFAULT_FORM = {
  name: '',
  category: 'Fresh Beverages',
  description: '',
  image: '/images/mango.svg',
  minPrice: 25,
  maxPrice: 35,
  currentPrice: 25,
  status: 'active',
};

export default function ProductFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialProduct = null,
  submitting = false,
}) {
  const [formData, setFormData] = useState(DEFAULT_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialProduct) {
      setFormData({
        name: initialProduct.name || '',
        category: initialProduct.category || 'Fresh Beverages',
        description: initialProduct.description || '',
        image: initialProduct.image || '',
        minPrice: initialProduct.minPrice ?? 25,
        maxPrice: initialProduct.maxPrice ?? 35,
        currentPrice: initialProduct.currentPrice ?? 25,
        status: initialProduct.status || 'active',
      });
    } else {
      setFormData(DEFAULT_FORM);
    }
  }, [isOpen, initialProduct]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const min = Number(formData.minPrice);
    const max = Number(formData.maxPrice);
    const current = Number(formData.currentPrice);

    if (max < min) {
      setError('Maximum price must be greater than or equal to minimum price.');
      return;
    }
    if (current < min || current > max) {
      setError('Current price must be between minimum price and maximum price.');
      return;
    }

    try {
      await onSubmit({
        name: formData.name.trim(),
        category: formData.category.trim(),
        description: formData.description.trim(),
        image: formData.image.trim(),
        minPrice: min,
        maxPrice: max,
        currentPrice: current,
        status: formData.status,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg bg-market-card border border-slate-800 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-market-text">
              {initialProduct ? `Edit ${initialProduct.name}` : 'Add Beverage Product'}
            </h2>
            <p className="text-xs text-market-muted mt-0.5">
              Configure beverage metadata and INR price bounds.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-market-muted hover:text-market-text hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 rounded-lg bg-market-red/10 border border-market-red/30 p-3 text-xs text-red-300">
              <AlertCircle className="h-4 w-4 text-market-red shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Beverage Name
              </label>
              <input
                name="name"
                type="text"
                required
                minLength={2}
                value={formData.name}
                onChange={handleChange}
                placeholder="e.g., Mango"
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Category
              </label>
              <input
                name="category"
                type="text"
                required
                value={formData.category}
                onChange={handleChange}
                placeholder="Tropical Juices"
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-market-muted mb-1.5">
              Description
            </label>
            <textarea
              name="description"
              required
              minLength={5}
              rows={3}
              value={formData.description}
              onChange={handleChange}
              placeholder="Describe flavor profile and serving style..."
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-market-muted mb-1.5">
              Image Path or URL
            </label>
            <input
              name="image"
              type="text"
              value={formData.image}
              onChange={handleChange}
              placeholder="/images/mango.svg"
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text font-mono"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PRESET_IMAGES.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, image: preset.value }))}
                  className="px-2 py-1 rounded text-[11px] bg-slate-800 hover:bg-slate-700 text-market-muted hover:text-market-text cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Min Price (₹)
              </label>
              <input
                name="minPrice"
                type="number"
                min="1"
                step="0.5"
                required
                value={formData.minPrice}
                onChange={handleChange}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3 py-2 text-sm font-mono text-market-text"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Current (₹)
              </label>
              <input
                name="currentPrice"
                type="number"
                min="1"
                step="0.5"
                required
                value={formData.currentPrice}
                onChange={handleChange}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3 py-2 text-sm font-mono text-market-text"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-market-muted mb-1.5">
                Max Price (₹)
              </label>
              <input
                name="maxPrice"
                type="number"
                min="1"
                step="0.5"
                required
                value={formData.maxPrice}
                onChange={handleChange}
                className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3 py-2 text-sm font-mono text-market-text"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-market-muted mb-1.5">
              Listing Status
            </label>
            <select
              name="status"
              value={formData.status}
              onChange={handleChange}
              className="w-full rounded-lg bg-market-bg border border-slate-700 focus:border-market-blue focus:outline-none px-3.5 py-2 text-sm text-market-text"
            >
              <option value="active">Active (Visible to Customers)</option>
              <option value="inactive">Inactive (Hidden from Catalogue)</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-medium text-market-text cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-market-blue hover:bg-blue-500 disabled:opacity-60 text-sm font-semibold text-white cursor-pointer"
            >
              {submitting ? 'Saving...' : initialProduct ? 'Save Changes' : 'Create Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
