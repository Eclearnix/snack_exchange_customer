import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Trash2, Upload, X } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import { uploadCounterProductImage } from '../../services/product.service';
import { resolveProductImageUrl } from '../../utils/image';
import { isNonVegProduct } from '../../utils/diet';

const FIXED_MIN_PRICE = 25;
const FIXED_MAX_PRICE = 35;
const DEFAULT_SERVING_ML = 250;
const DEFAULT_TANK_LITRES = 16;

const clampWholeMarketPrice = (val, fallback = FIXED_MIN_PRICE) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(FIXED_MAX_PRICE, Math.max(FIXED_MIN_PRICE, Math.round(num)));
};

const litresToServings = (litres) => {
  const n = Number(litres);
  if (!Number.isFinite(n) || n < 0) return -1;
  return Math.round((n * 1000) / DEFAULT_SERVING_ML);
};

const servingsToLitres = (servings) => {
  const n = Number(servings);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Number(((n * DEFAULT_SERVING_ML) / 1000).toFixed(2));
};

const DEFAULT_FORM = {
  name: '',
  category: '',
  customCategory: '',
  isVeg: true,
  description: '',
  image: '',
  currentPrice: 99,
  initialStock: 10,
  lowStockThreshold: 5,
  status: 'active',
};

const CATEGORY_PRESETS = [
  'planet Sodas',
  'Mojitos',
  'Popcorn',
  'Burgers',
  'Pizza',
  'French Fries',
  'Crunchies & Fries Corner',
  'Gourmet & Bespoke Foods',
  'MRP Items',
];

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

const compressRasterDataUrl = (rawDataUrl, mimeType) =>
  new Promise((resolve) => {
    if (!mimeType || mimeType === 'image/svg+xml' || typeof Image === 'undefined') {
      resolve(rawDataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      const maxDim = 560;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(1, Math.round((img.width || maxDim) * scale));
      const h = Math.max(1, Math.round((img.height || maxDim) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

export default function CounterProductFormModal({
  open,
  product,
  categories = [],
  defaultCategory = '',
  onClose,
  onSave,
}) {
  const isEditing = Boolean(product?._id);
  const fileInputRef = useRef(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [creatingNewCategory, setCreatingNewCategory] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const { showError } = useToast();

  const allCategoryOptions = Array.from(
    new Set([...CATEGORY_PRESETS, ...categories.filter((c) => c && c !== 'All')])
  );

  useEffect(() => {
    if (!open) return;
    setUploadingImage(false);
    setCreatingNewCategory(false);
    if (product) {
      const cat = product.category || 'Burgers';
      const isSoda = String(cat).trim().toLowerCase() === 'planet sodas';
      setForm({
        name: product.name || '',
        category: cat,
        customCategory: '',
        isVeg: !isNonVegProduct(product),
        description: product.description || '',
        image: product.image || '',
        currentPrice: isSoda
          ? clampWholeMarketPrice(product.currentPrice, FIXED_MIN_PRICE)
          : Number(product.currentPrice || 99),
        initialStock: isSoda
          ? servingsToLitres(product.stock?.availableStock ?? 0)
          : Number(product.stock?.availableStock ?? 0),
        lowStockThreshold: isSoda
          ? servingsToLitres(product.stock?.lowStockThreshold ?? 10)
          : Number(product.stock?.lowStockThreshold ?? 5),
        status: product.status || 'active',
      });
    } else {
      const initCat =
        defaultCategory && defaultCategory !== 'All' ? defaultCategory : allCategoryOptions[0] || 'Burgers';
      setForm({
        ...DEFAULT_FORM,
        category: initCat,
        currentPrice: String(initCat).trim().toLowerCase() === 'planet sodas' ? FIXED_MIN_PRICE : 99,
      });
    }
  }, [open, product, defaultCategory]);

  if (!open) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showError('Please select a PNG, JPG, WEBP, GIF, or SVG image.', 'Invalid Image');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showError('Image size must be 5 MB or smaller.', 'File Too Large');
      return;
    }

    setUploadingImage(true);
    try {
      const rawDataUrl = await readFileAsDataUrl(file);
      const compactDataUrl = await compressRasterDataUrl(rawDataUrl, file.type);
      const res = await uploadCounterProductImage({
        dataUrl: compactDataUrl,
        fileName: file.name,
      });
      setForm((prev) => ({ ...prev, image: res.data.imageUrl }));
    } catch (err) {
      showError(err.message, 'Upload Failed');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const effectiveCategory = (creatingNewCategory ? form.customCategory : form.category).trim();
  const isSodaCategory = effectiveCategory.toLowerCase() === 'planet sodas';

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!effectiveCategory || effectiveCategory.length < 2) {
      showError('Please select or enter a category name.', 'Category Required');
      return;
    }

    const curP = Number(form.currentPrice);
    if (isSodaCategory) {
      if (!Number.isInteger(curP) || curP < FIXED_MIN_PRICE || curP > FIXED_MAX_PRICE) {
        showError(
          `Soda price must be a whole Rupee between ₹${FIXED_MIN_PRICE} and ₹${FIXED_MAX_PRICE}.`,
          'Invalid Price'
        );
        return;
      }
    } else if (!Number.isFinite(curP) || curP < 1) {
      showError('Price must be at least ₹1.', 'Invalid Price');
      return;
    }

    const initStockVal = isSodaCategory
      ? litresToServings(form.initialStock)
      : Math.max(0, Math.round(Number(form.initialStock || 0)));
    const lowAlertVal = isSodaCategory
      ? litresToServings(form.lowStockThreshold)
      : Math.max(0, Math.round(Number(form.lowStockThreshold || 0)));

    if (!isEditing && isSodaCategory && (!Number.isInteger(initStockVal) || initStockVal < 0)) {
      showError('Starting soda must be entered in 0.25 L steps (e.g. 16 L).', 'Invalid Volume');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: form.name.trim(),
        category: effectiveCategory,
        isVeg: Boolean(form.isVeg),
        description:
          form.description.trim() || `${form.name.trim()} (${effectiveCategory})`,
        image: form.image.trim(),
        minPrice: isSodaCategory ? FIXED_MIN_PRICE : curP,
        maxPrice: isSodaCategory ? FIXED_MAX_PRICE : curP,
        currentPrice: curP,
        status: form.status,
        ...(!isEditing ? { initialStock: initStockVal, lowStockThreshold: lowAlertVal } : {}),
      });
      onClose();
    } catch (err) {
      showError(err.message, 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = resolveProductImageUrl(form.image);

  return (
    <div className="fixed inset-0 z-50 bg-[#113819]/45 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E7EB] bg-[#FAFAFC]">
          <div>
            <h2 className="text-base font-extrabold text-[#113819]">
              {isEditing ? `Edit ${product.name}` : 'Add New Product'}
            </h2>
            <p className="text-xs text-[#6B7280]">
              Choose or create a category, select Veg or Non-Veg, and enter product details.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#113819] hover:bg-gray-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1.5">
              Drink Photo
            </label>
            <div className="relative rounded-2xl border border-dashed border-[#4CBB17]/40 bg-[#F4FCF5] overflow-hidden p-4">
              {previewUrl && (
                <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                  <img
                    src={previewUrl}
                    alt={form.name || 'Drink preview'}
                    className="h-full w-full object-cover opacity-35"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-white/85 via-white/75 to-white/90" />
                </div>
              )}

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-white border border-[#E5E7EB] flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                    {previewUrl ? (
                      <img src={previewUrl} alt="Preview" className="h-full w-full object-cover" />
                    ) : (
                      <ImagePlus className="h-5 w-5 text-[#4CBB17]" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#113819]">
                      {uploadingImage
                        ? 'Adding photo...'
                        : previewUrl
                          ? 'Photo ready — shown across Counter, Owner & TV'
                          : 'Choose a photo from your device'}
                    </p>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">
                      PNG, JPG, WEBP, GIF, or SVG (max 5 MB).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#4CBB17] hover:bg-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{previewUrl ? 'Replace Pic' : 'Upload Pic'}</span>
                  </button>
                  {previewUrl && (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, image: '' }))}
                      title="Remove picture"
                      className="p-2 rounded-xl bg-white border border-red-200 text-[#EF4444] hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            <input
              name="image"
              type="text"
              maxLength={500000}
              value={form.image}
              onChange={handleChange}
              placeholder="Or paste a photo web link (optional)"
              className="mt-2 w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-xs text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            />
          </div>

          {/* Step 1: Category (Select Existing or Create New) */}
          <div className="space-y-2 rounded-xl bg-[#F4FCF5] border border-[#4CBB17]/25 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[#113819]">
                1. Category
              </label>
              <button
                type="button"
                onClick={() => setCreatingNewCategory((v) => !v)}
                className="text-[11px] font-bold text-[#4CBB17] hover:underline cursor-pointer"
              >
                {creatingNewCategory ? 'Select Existing Category' : '+ Create New Category'}
              </button>
            </div>
            {creatingNewCategory ? (
              <input
                name="customCategory"
                type="text"
                required
                minLength={2}
                maxLength={50}
                value={form.customCategory}
                onChange={handleChange}
                placeholder="Enter new category name (e.g. Momos, Waffles)"
                className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17]"
              />
            ) : (
              <select
                name="category"
                value={form.category}
                onChange={handleChange}
                className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3.5 py-2 text-sm font-semibold text-[#113819] focus:outline-none focus:border-[#4CBB17]"
              >
                {allCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Step 2: Veg or Non-Veg */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#113819]">
              2. Type (Veg / Non-Veg)
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, isVeg: true }))}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 transition-all cursor-pointer ${
                  form.isVeg
                    ? 'bg-[#EAFCE2] text-[#113819] border-[#16A34A]'
                    : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-sm border border-[#16A34A] flex items-center justify-center bg-white">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                </span>
                <span>Veg</span>
              </button>
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, isVeg: false }))}
                className={`inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 transition-all cursor-pointer ${
                  !form.isVeg
                    ? 'bg-red-50 text-red-700 border-red-600'
                    : 'bg-[#FAFAFC] text-[#6B7280] border-[#E5E7EB]'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-sm border border-red-600 flex items-center justify-center bg-white">
                  <span className="h-2 w-2 rounded-full bg-red-600" />
                </span>
                <span>Non-Veg</span>
              </button>
            </div>
          </div>

          {/* Step 3: Product Name & Price */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">
                3. Product Name
              </label>
              <input
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Cheese Corn Momos"
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#113819] mb-1">
                {isSodaCategory ? 'Price (₹25–₹35)' : 'Selling Price (₹)'}
              </label>
              <input
                name="currentPrice"
                type="number"
                required
                min={isSodaCategory ? FIXED_MIN_PRICE : 1}
                max={isSodaCategory ? FIXED_MAX_PRICE : undefined}
                step={1}
                value={form.currentPrice}
                onChange={handleChange}
                className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm font-mono font-bold text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1">
              Description
            </label>
            <textarea
              name="description"
              maxLength={500}
              rows={2}
              value={form.description}
              onChange={handleChange}
              placeholder="Short description of this product (optional)..."
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            />
          </div>

          {!isEditing && (
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#F4FCF5] border border-[#E5E7EB] p-3">
              <div>
                <label className="block text-xs font-semibold text-[#113819] mb-1">
                  {isSodaCategory ? 'Starting Soda (Litres)' : 'Initial Stock (pcs)'}
                </label>
                <input
                  name="initialStock"
                  type="number"
                  min={0}
                  step={isSodaCategory ? 0.25 : 1}
                  required
                  value={form.initialStock}
                  onChange={handleChange}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#113819] mb-1">
                  {isSodaCategory ? 'Low Soda Alert (Litres)' : 'Low Stock Alert (pcs)'}
                </label>
                <input
                  name="lowStockThreshold"
                  type="number"
                  min={0}
                  step={isSodaCategory ? 0.25 : 1}
                  required
                  value={form.lowStockThreshold}
                  onChange={handleChange}
                  className="w-full rounded-xl bg-white border border-[#E5E7EB] px-3 py-2 text-sm font-mono text-[#113819] focus:outline-none focus:border-[#4CBB17]"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#113819] mb-1">
              Show on Counter Portal?
            </label>
            <select
              name="status"
              value={form.status}
              onChange={handleChange}
              className="w-full rounded-xl bg-[#FAFAFC] border border-[#E5E7EB] px-3.5 py-2 text-sm text-[#113819] focus:outline-none focus:border-[#4CBB17] focus:bg-white"
            >
              <option value="active">Yes — Active on Counter</option>
              <option value="inactive">No — Hidden from Counter</option>
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E5E7EB] text-xs font-semibold text-[#6B7280] hover:text-[#113819] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploadingImage}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#4CBB17] to-[#4CBB17] text-[#113819] text-xs font-bold shadow-sm hover:brightness-95 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
